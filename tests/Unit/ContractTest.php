<?php

namespace Tests\Unit;

use App\Contract;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class ContractTest extends TestCase
{
    public function test_registry()
    {
        foreach (glob(base_path('contracts/examples/modules/M*.json')) as $file) {
            $node = json_decode(file_get_contents($file));
            Contract::schema('module', $node);
            $node->variant = 'invalid';
            try {
                Contract::schema('module', $node);
                $this->fail($file);
            } catch (HttpException $e) {
                $this->assertSame(422, $e->getStatusCode());
            }
        }
    }

    public function test_the_kept_contract_is_the_contract(): void
    {
        $built = base_path('bootstrap/cache/management.php');
        $this->assertFileDoesNotExist($built, 'Only deploy/build.sh keeps the contract. A computer for development reads it.');
        try {
            exec('php '.escapeshellarg(base_path('scripts/build-management.php')).' 2>&1', $said, $code);
            $this->assertSame([0, []], [$code, $said]);
            $this->assertSame(require base_path('contracts/management.php'), require $built);
            $this->assertStringContainsString('php scripts/build-management.php', file_get_contents(base_path('deploy/build.sh')));
        } finally {
            @unlink($built);
        }
    }
}
