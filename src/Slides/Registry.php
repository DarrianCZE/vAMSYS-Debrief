<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** Finds slides by folder name: first ours, then the VA's own in custom/slides. */
final class Registry
{
    /** @var array<string, Slide> */
    private array $loaded = [];

    /**
     * @param list<string> $folders
     * @param bool $compares whether pilots are compared with the airline, see Comparisons
     */
    public function __construct(private readonly array $folders, public readonly bool $compares = Comparisons::LIVE)
    {
    }

    /** @param bool $demo only made-up pilots and figures */
    public static function standard(bool $demo = false): self
    {
        return new self([DEBRIEF_APP . '/slides', DEBRIEF_ROOT . '/custom/slides'], $demo || Comparisons::LIVE);
    }

    /** @return list<string> */
    public function ids(): array
    {
        $ids = [];
        foreach ($this->folders as $folder) {
            foreach (glob($folder . '/*/Slide.php') ?: [] as $file) {
                $id = basename(dirname($file));
                if (!$this->isHidden($folder, $id)) {
                    $ids[] = $id;
                }
            }
        }
        return array_values(array_unique($ids));
    }

    private function isHidden(string $folder, string $id): bool
    {
        return !$this->compares && $id === Comparisons::SLIDE && $folder === DEBRIEF_APP . '/slides';
    }

    /** A slide of the VA's own, in custom/slides. */
    public function isOwn(string $id): bool
    {
        $ours = DEBRIEF_APP . '/slides';
        return preg_match('/^[a-z][a-z0-9_]{0,40}$/', $id) === 1 && (!is_file("$ours/$id/Slide.php") || $this->isHidden($ours, $id)) && is_file(DEBRIEF_ROOT . "/custom/slides/$id/Slide.php");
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
            if (is_file($file) && !$this->isHidden($folder, $id)) {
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
        $lines = $this->compares && in_array(Comparisons::SLIDE, $ids, true);
        return $lines ? $needs : array_values(array_filter($needs, static fn (Need $need): bool => !in_array($need, Comparisons::LINES, true)));
    }
}
