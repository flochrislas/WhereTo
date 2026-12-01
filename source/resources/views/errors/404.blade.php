{{-- The page of an address that does not exist, in the layout of the site: the header leads back to the home page.
     Laravel shows it for any 404. The web variant of the export (App\Support\Standalone) writes it as 404.html,
     the file a host like GitHub Pages serves for an unknown address. No route matched, so no language was set:
     it is in English, the default language. --}}
@extends('layouts.app')

@section('title', __('Page not found'))
@section('description', __('This page does not exist.'))
{{-- Shown at any unknown address: it names none as its own (no canonical link, no og:url in the layout) --}}
@section('noAddress', '1')

{{-- Not a page to index --}}
@push('head')
    <meta name="robots" content="noindex">
@endpush

@section('content')
<div class="notFound">
  <p>{{ __('This page does not exist.') }}</p>
  <p><a href="{{ \App\Support\LocaleUrl::route('home') }}">{{ __('Back to the home page') }}</a></p>
</div>
@endsection
