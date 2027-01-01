<?php

namespace App\Api;

use App\Documents;
use App\Invitations;
use App\Publishing;
use App\Scope;
use App\SecondFactor;
use App\Studio;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;
use Symfony\Component\HttpFoundation\Response;

class Gateway
{
    public static function schema($schema)
    {
        return json_decode(json_encode($schema + ['components' => ['schemas' => config('management.schemas')]]));
    }

    public function __invoke(Request $r)
    {
        $operation = substr($r->route()->getName(), 4);
        $spec = config("management.operations.$operation");
        $brand = $r->route('brandId');
        $ability = match (true) {
            in_array($operation, ['getSubmission', 'listSubmissions']) => 'inbox',
            preg_match('/Connector|Placement/', $operation) === 1 => 'integration',
            preg_match('/Member|Invitation|Audit/', $operation) === 1 => 'admin',
            str_starts_with($operation, 'get'), str_starts_with($operation, 'list'), $operation === 'createPagePreview', $operation === 'revokePreview' => 'read',
            preg_match('/^publish|^rollback|^cancel|^disable|^archivePage|^createSchedule|^createTemplateVersion/', $operation) === 1 => 'publish',
            in_array($operation, ['updateBrand', 'putDestinations', 'replaceBrandSettingsDraft']) => 'admin',
            default => 'edit'
        };
        if ($brand) {
            Scope::check($brand, $ability);
        }
        if ($spec['input']) {
            abort_unless($r->isJson(), 415, 'Send application/json.');
            abort_if(strlen($r->getContent()) > 2000000, 413);
            $body = json_decode($r->getContent());
            abort_unless(is_object($body), 400, 'Send a JSON object.');
            $error = (new Validator)->validate($body, self::schema($spec['input']))->error();
            // The standalone contract adds per-type payload constraints.
            if (! $error && $operation === 'putDestinations') {
                $registry = (object) ['version' => 1, 'etag' => 'v1', 'actions' => $body->actions];
                $schema = json_decode(file_get_contents(base_path('contracts/destinations.schema.json')));
                $error = (new Validator)->validate($registry, $schema)->error();
            }
            if ($error) {
                throw ValidationException::withMessages((new ErrorFormatter)->format($error));
            }
        }
        if (in_array('IfMatch', $spec['headers'])) {
            abort_unless($r->hasHeader('If-Match'), 428, 'If-Match required.');
        }
        $run = function () use ($operation, $r, $brand, $spec) {
            $value = $this->execute($operation, $r, $brand);
            if ($value instanceof Response) {
                return $value;
            }

            return response()->json($value, $spec['status']);
        };
        if (! in_array('IdempotencyKey', $spec['headers'])) {
            return $this->reply($run());
        }
        $key = $r->header('Idempotency-Key');
        abort_unless(is_string($key) && strlen($key) >= 8 && strlen($key) <= 120, 400, 'Provide Idempotency-Key of 8 to 120 characters.');

        return DB::transaction(function () use ($r, $run, $key, $spec, $brand, $ability) {
            $actor = auth()->id();
            DB::table('users')->whereId($actor)->lockForUpdate()->firstOrFail();
            if ($brand) {
                Scope::check($brand, $ability);
            }
            $match = ['actor' => $actor, 'path' => $r->path(), 'request_key' => $key];
            $digest = hash('sha256', $r->getContent());
            $prior = DB::table('api_requests')->where($match)->first();
            if ($prior) {
                abort_if($prior->digest !== $digest, 409, 'Request key already used for different input.');

                if ($spec['status'] === 204) {
                    return response()->noContent();
                }

                return $this->reply(response()->json(json_decode($prior->response), $spec['status']));
            }
            $r->headers->set('Idempotency-Key', hash('sha256', $r->path().'/'.$key));
            $response = $run();
            if ($response->isSuccessful()) {
                DB::table('api_requests')->insert($match + ['digest' => $digest, 'response' => $response->getContent() ?: 'null']);
            }

            return $this->reply($response);
        });
    }

    private function reply($response)
    {
        if ($response instanceof JsonResponse && isset($response->getData()->etag)) {
            $response->header('ETag', $response->getData()->etag);
        }

        return $response;
    }

    public static function precondition($version)
    {
        if (request()->header('If-Match') !== '"v'.$version.'"') {
            throw new HttpResponseException(response()->json(['message' => 'Version changed. Reload to review.', 'current_version' => $version, 'current_etag' => '"v'.$version.'"'], 412)->header('ETag', '"v'.$version.'"'));
        }
    }

    private function execute($op, $r, $b)
    {
        if (preg_match('/Placement|Connector/', $op)) {
            return (new Integrations)->handle($op, $r, $b);
        }
        if (str_contains($op, 'Media')) {
            return (new Assets)->handle($op, $r, $b);
        }
        if ($op === 'getJob' && ($asset = DB::table('media')->whereBrand($b)->whereId($r->route('jobId'))->first())) {
            return Assets::job($asset);
        }
        $actor = auth()->id();
        $studio = new Studio;
        $brands = Scope::brands($actor);
        $workspace = DB::table('workspaces')->whereOwner($actor)->orderBy('id')->value('id');
        switch ($op) {
            case 'getSession':
                $first = (clone $brands)->orderBy('b.id')->first();
                $workspace = $first->workspace ?? $workspace;
                abort_unless($workspace, 403);
                $role = $first->role ?? 'Owner';
                $permissions = match ($role) {
                    'Owner','Administrator' => ['draft.edit', 'release.publish', 'brand.manage'],'Editor' => ['draft.edit'],'Publisher' => ['release.publish'],default => []
                };

                if ($first->also_editor ?? false) {
                    $permissions[] = 'draft.edit';
                }
                if ($role === 'Owner' || ($first->integration_access ?? false)) {
                    $permissions[] = 'integration.manage';
                }

                return ['user_id' => (string) $actor, 'display_name' => $r->user()->name, 'workspace_id' => $workspace, 'role' => strtolower($role), 'brand_ids' => $brands->where('b.workspace', $workspace)->get()->where('role', $role)->where('also_editor', $first->also_editor ?? false)->where('integration_access', $first->integration_access ?? false)->pluck('id')->values(), 'permissions' => $permissions, 'mfa_verified' => SecondFactor::verified($r)];
            case 'listBrands':return Pages::of($brands, $this->brand(...), 'b.id');
            case 'createBrand':
                abort_unless($workspace, 403);
                abort_if(DB::table('brands')->whereWorkspace($workspace)->whereSlug($r->slug)->exists(), 409);
                $r->merge(['workspace' => $workspace]);
                $id = $studio->create($r)['id'];

                return $this->brand(Scope::check($id));
            case 'getBrand':return $this->brand(Scope::check($b));
            case 'updateBrand':
                return DB::transaction(function () use ($b, $r) {
                    $row = DB::table('brands')->whereId($b)->lockForUpdate()->firstOrFail();
                    self::precondition($row->version);
                    if ($r->slug) {
                        abort_if(DB::table('brands')->whereWorkspace($row->workspace)->whereSlug($r->slug)->where('id', '!=', $b)->exists(), 409);
                    }
                    DB::table('brands')->whereId($b)->update($r->only('name', 'slug') + ['version' => $row->version + 1]);
                    Scope::audit($b, 'brand.metadata', $b, $row->version + 1);

                    return $this->brand(Scope::check($b));
                });
            case 'listMembers':return Pages::of(DB::table('members')->join('users', 'users.id', 'staff')->whereBrand($b), fn ($m) => $this->member($m, $b), 'staff');
            case 'getMember':case 'updateMember':
                $member = $studio->staff($r, $b, $r->route('userId'));

                return is_object($member) && isset($member->staff) ? $this->member($member, $b) : $member;
            case 'createInvitation':return (new Invitations)->invite($r, $b);
            case 'listAuditEvents':
                return Pages::of(DB::table('audit')->whereBrand($b), fn ($a) => ['id' => (string) $a->id, 'actor_id' => (string) $a->actor, 'action' => Str::limit($a->event, 90, ''), 'object_id' => (string) $a->target, 'object_kind' => explode(' ', $a->event)[0], 'result' => $a->result, 'occurred_at' => date(DATE_ATOM, strtotime($a->created_at))], 'id', true);
            case 'listSubmissions':case 'getSubmission':
                $query = DB::table('submissions')->whereBrand($b)->where('expires', '>', now());
                Scope::audit($b, 'inbox.read', $r->route('submissionId') ?? $b);
                $view = fn ($s) => ['id' => $s->id, 'form_revision_id' => $s->revision, 'fields' => json_decode(decrypt($s->body, false))->fields, 'received_at' => date(DATE_ATOM, strtotime($s->created_at)), 'retention_until' => date(DATE_ATOM, strtotime($s->expires)), 'status' => $s->status];

                return $op === 'listSubmissions' ? Pages::of($query, $view) : $view($query->whereId($r->route('submissionId'))->firstOrFail());
            case 'revokePreview':return (new Publishing)->revoke($b, $r->route('grantId'));
        }

        return (new Content)->handle($op, $r, $b);
    }

    private function brand($b)
    {
        $settings = Documents::find($b->id, 'settings')->document;

        return ['id' => $b->id, 'public_id' => $b->id, 'name' => $b->name, 'slug' => $b->slug ?? $b->id, 'version' => $b->version, 'etag' => '"v'.$b->version.'"', 'default_locale' => $settings->default_locale, 'locales' => $settings->locales, 'default_footer_id' => $settings->default_footer_id, 'live_release_id' => $b->live, 'status' => 'active'];
    }

    private function member($m, $b)
    {
        return ['user_id' => (string) $m->staff, 'display_name' => $m->name, 'role' => strtolower($m->role), 'brand_ids' => [$b], 'status' => $m->suspended ? 'suspended' : 'active', 'version' => $m->version, 'etag' => '"v'.$m->version.'"'];
    }
}
