<?php

declare(strict_types=1);

namespace Debrief\Consent;

use Debrief\Store\Store;

/** Keeps every consent text that was ever shown, with the day it was first shown. Nothing about who agreed. */
final class Archive
{
    public static function keep(Store $store, ConsentText $text, string $today): void
    {
        if (isset(($store->read('consents') ?? [])['texts'][$text->version])) {
            return;
        }
        $store->change('consents', static function (?array $data) use ($text, $today): array {
            $texts = is_array($data['texts'] ?? null) ? $data['texts'] : [];
            $texts[$text->version] ??= ['first_shown' => $today, 'heading' => $text->heading, 'paragraphs' => $text->paragraphs, 'privacy_policy' => $text->privacyUrl];
            return [['texts' => $texts], null];
        });
    }
}
