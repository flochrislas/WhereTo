<?php

/*
|--------------------------------------------------------------------------
| WhereTo settings
|--------------------------------------------------------------------------
*/

return [

    /*
    | The stand-alone mode of the views (doc/16-standalone-apk-plan.md): the date of the export, or null on the
    | website. Never set from .env: only "php artisan app:export-static" sets it, at run time, while it writes the
    | pages of the Android app. In that mode the URLs are root-relative, the layout loads whereto-local.js, and the
    | controls that make no sense without a server (Copy URL, the manifest) are not printed (App\Support\Standalone).
    */
    'standalone' => null,

    /*
    | The web variant of that mode (doc/18-hosting-on-github-pages.md): the public address of the export when it is
    | published as a website by a file host (https://flochrislas.github.io/WhereTo), or null. Never set from .env
    | either: "php artisan app:export-static --web=<address>" sets it, with APP_URL, while it writes the pages.
    */
    'web_url' => null,

];
