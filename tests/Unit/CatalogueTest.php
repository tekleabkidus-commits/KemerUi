<?php

namespace Tests\Unit;

use Tests\TestCase;

class CatalogueTest extends TestCase
{
    public function test_keys_and_variants()
    {
        $catalog = json_decode(file_get_contents(base_path('contracts/module_catalogue.json')));
        $this->assertCount(28, $catalog->modules);
        $variants = 0;
        foreach ($catalog->modules as $i => $module) {
            $this->assertSame(sprintf('M%02d', $i + 1), $module->id);
            $keys = array_column($module->variants, 'key');
            $this->assertContains($module->default_variant, $keys);
            $this->assertEquals($keys, array_unique($keys));
            $variants += count($keys);
        }
        $this->assertSame(86, $variants);
    }
}
