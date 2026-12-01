<?php

namespace App\Support;

/**
 * Absolute URLs for the search engines (sitemap, canonical, Open Graph, JSON-LD), always built on APP_URL,
 * the public address of the deployment, never on the hostname of the incoming request: a request through
 * another name (an IP, a staging alias) must still name the canonical page, and the sitemap is cached forever.
 * In the web variant of the export (App\Support\Standalone) APP_URL is the public address given to the export
 * command, base path included.
 */
final class PublicUrl
{
    /** APP_URL plus a path, e.g. to('/restaurant/details/1') or to(route('home', absolute: false)) */
    public static function to(string $path): string
    {
        $root = config('app.url');
        $root = is_string($root) && $root !== '' ? rtrim($root, '/') : 'http://localhost';

        $path = '/'.ltrim($path, '/');

        // The web variant of the export: a page is served at <path>/ (Standalone::link())
        return $root.(Standalone::web() ? Standalone::withSlash($path) : $path);
    }
}
