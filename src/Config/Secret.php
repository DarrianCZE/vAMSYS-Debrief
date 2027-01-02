<?php

declare(strict_types=1);

namespace Debrief\Config;

use Debrief\Store\Store;

/**
 * The Operations API client for the airline data. It has its own file, so that a pilot's visit
 * never opens it. The secret can be written and used, but no page ever gets it back.
 */
final readonly class Secret
{
    public function __construct(private Store $store, private Config $config)
    {
    }

    public function inFile(): bool
    {
        return $this->config->values['vamsys']['ops_client_secret'] !== null;
    }

    /** @return array{client: ?int, saved: ?string} the day it was saved, or "file" */
    public function status(): array
    {
        if ($this->inFile()) {
            return ['client' => $this->config->values['vamsys']['ops_client_id'], 'saved' => 'file'];
        }
        $data = $this->store->read('secret');
        $fine = is_int($data['client'] ?? null) && is_string($data['secret'] ?? null);
        return ['client' => is_int($data['client'] ?? null) ? $data['client'] : null, 'saved' => $fine ? (string) $data['saved'] : null];
    }

    public function save(int $client, #[\SensitiveParameter] string $secret, string $today): void
    {
        $this->store->write('secret', ['client' => $client, 'secret' => $secret, 'saved' => $today] + ($this->store->read('secret') ?? []));
    }

    /** Also the copy from an update that is still running. The client ID isn't secret, and staff need it if they add a new one. */
    public function remove(): void
    {
        $this->store->write('secret', array_diff_key($this->store->read('secret') ?? [], ['secret' => 1, 'saved' => 1]) + ['client' => null]);
        $this->store->delete('update-secret');
    }

    /** @return array{int, string}|null only for a download or a test */
    public function reveal(): ?array
    {
        $own = $this->config->values['vamsys'];
        if ($this->inFile()) {
            return [$own['ops_client_id'], $own['ops_client_secret']];
        }
        $data = $this->store->read('secret');
        return is_int($data['client'] ?? null) && is_string($data['secret'] ?? null) ? [$data['client'], $data['secret']] : null;
    }
}
