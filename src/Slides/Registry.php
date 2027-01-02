<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** Finds slides by folder name: first ours, then the VA's own in custom/slides. */
final class Registry
{
    /** @var array<string, Slide> */
    private array $loaded = [];

    /** @param list<string> $folders */
    public function __construct(private readonly array $folders)
    {
    }

    public static function standard(): self
    {
        return new self([DEBRIEF_APP . '/slides', DEBRIEF_ROOT . '/custom/slides']);
    }

    /** @return list<string> */
    public function ids(): array
    {
        $ids = [];
        foreach ($this->folders as $folder) {
            foreach (glob($folder . '/*/Slide.php') ?: [] as $file) {
                $ids[] = basename(dirname($file));
            }
        }
        return array_values(array_unique($ids));
    }

    /** A slide of the VA's own, in custom/slides. */
    public function isOwn(string $id): bool
    {
        return preg_match('/^[a-z][a-z0-9_]{0,40}$/', $id) === 1 && !is_file(DEBRIEF_APP . "/slides/$id/Slide.php") && is_file(DEBRIEF_ROOT . "/custom/slides/$id/Slide.php");
    }

    public function get(string $id): ?Slide
    {
        if (isset($this->loaded[$id])) {
            return $this->loaded[$id];
        }
        // The ID becomes part of a path, so it must be a plain name.
        if (!preg_match('/^[a-z][a-z0-9_]{0,40}$/', $id)) {
            return null;
        }
        foreach ($this->folders as $folder) {
            $file = "$folder/$id/Slide.php";
            if (is_file($file)) {
                $slide = (static fn (): mixed => require $file)();
                return $slide instanceof Slide ? $this->loaded[$id] = $slide : null;
            }
        }
        return null;
    }

    /**
     * @param list<string> $ids
     * @return list<Need>
     */
    public function needs(array $ids): array
    {
        $needs = [];
        foreach ($ids as $id) {
            foreach ($this->needsOf($id, $ids) as $need) {
                $needs[$need->name] = $need;
            }
        }
        return array_values($needs);
    }

    /**
     * What one slide needs. Its line with a comparison depends on the others: the slide "You and the
     * airline" switches all lines on and off, so that no VA compares its pilots without choosing to.
     *
     * @param list<string> $ids all slides in use
     * @return list<Need>
     */
    public function needsOf(string $id, array $ids): array
    {
        $needs = $this->get($id)?->needs() ?? [];
        return in_array(Comparisons::SLIDE, $ids, true) ? $needs : array_values(array_filter($needs, static fn (Need $need): bool => !in_array($need, Comparisons::LINES, true)));
    }
}
