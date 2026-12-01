<?php

namespace App\Support;

/**
 * The stand-alone mode of the views: the pages written into the Android app by "php artisan app:export-static"
 * (doc/16-standalone-apk-plan.md). The export command turns it on by setting config('whereto.standalone') to the
 * export date; the website never does.
 *
 * In that mode the same files must work at any origin (the app's https://appassets.androidplatform.net/, the desktop
 * preview's http://localhost:<port>/), so every URL a page loads or follows is root-relative: /css/style.css,
 * /ja/restaurants, /restaurants/details/12, with no scheme and no host.
 *
 * The web variant (doc/18-hosting-on-github-pages.md) is the same export published as a website by a host that
 * only serves files (GitHub Pages): "app:export-static --web=<public address>" sets config('whereto.web_url').
 * It differs from the app's export where a public website does:
 *   - the site may live under a folder of its host (https://flochrislas.github.io/WhereTo): that folder, the base
 *     path, starts every URL of a page (/WhereTo/css/style.css, /WhereTo/ja/restaurants/);
 *   - a page is the file <path>/index.html, which such a host serves at <path>/ : the links end with a slash, or
 *     every one of them would cost a redirection;
 *   - what the app has no use for comes back: "Copy URL", the web manifest.
 */
final class Standalone
{
    /** The date of the export (ISO 8601, e.g. "2026-11-27T10:15:00+09:00"), or null on the website */
    public static function exportDate(): ?string
    {
        $date = config('whereto.standalone');

        return is_string($date) && $date !== '' ? $date : null;
    }

    /** Are the views rendered for the stand-alone app */
    public static function active(): bool
    {
        return self::exportDate() !== null;
    }

    /**
     * The public address of the web variant, without a final slash ("https://flochrislas.github.io/WhereTo"), or
     * null: on the website and in the export of the Android app
     */
    public static function webUrl(): ?string
    {
        $url = config('whereto.web_url');

        return self::active() && is_string($url) && $url !== '' ? rtrim($url, '/') : null;
    }

    /** Are the views rendered for the web variant of the export */
    public static function web(): bool
    {
        return self::webUrl() !== null;
    }

    /**
     * The folder of its host the web variant lives under, from its public address: "/WhereTo" for
     * https://flochrislas.github.io/WhereTo, "" at the root of a host, in the Android app and on the website
     */
    public static function basePath(): string
    {
        $url = self::webUrl();
        if ($url === null) {
            return '';
        }
        $path = trim((string) parse_url($url, PHP_URL_PATH), '/');

        return $path === '' ? '' : '/'.$path;
    }

    /**
     * The URL of a public file (css/style.css): root-relative in the stand-alone mode (after the base path of the
     * web variant), asset() on the website (absolute, on ASSET_URL when one is set)
     */
    public static function asset(string $path): string
    {
        return self::active() ? self::basePath().'/'.ltrim($path, '/') : asset($path);
    }

    /**
     * The link to a page or fragment of the export, from its path on the site (/ja/restaurants, with or without a
     * query string): the path itself in the Android app; in the web variant after the base path and with a final
     * slash (/WhereTo/ja/restaurants/), the address a file host serves <path>/index.html at.
     */
    public static function link(string $path): string
    {
        if (! self::web()) {
            return $path;
        }
        $query = strstr($path, '?');
        if ($query !== false) {
            $path = substr($path, 0, -strlen($query));
        }

        return self::basePath().self::withSlash('/'.ltrim($path, '/')).($query === false ? '' : $query);
    }

    /**
     * A path with a final slash, unless it names a file (its last segment has an extension: /sitemap.xml)
     */
    public static function withSlash(string $path): string
    {
        if (str_ends_with($path, '/') || str_contains(basename($path), '.')) {
            return $path;
        }

        return $path.'/';
    }

    /**
     * Is "Copy URL" printed: on the website and in the web variant, whose pages have a public address; not in the
     * Android app
     */
    public static function sharesUrls(): bool
    {
        return ! self::active() || self::web();
    }

    /**
     * Is a link button worth printing: always on the website (unchanged), and in the stand-alone app only when
     * the place has that link. In the app a button with no address would do nothing at all when tapped.
     */
    public static function offers(?string $url): bool
    {
        return ! self::active() || filled($url);
    }
}
