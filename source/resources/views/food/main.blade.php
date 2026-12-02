@extends('layouts.app')

@section('title', __('Food Info'))
@section('description', __('What is that dish? Short explanations of the foods you will meet in the restaurants of Shibuya: ramen, teishoku, katsu, gapao and many more.'))

@section('content')
{{-- The food page: every food tag of the restaurants as a chip, and under the chips a short text on each. A chip
     leads to its text, in this same page (no script: it works the same on the site, in the export and offline).
     The texts are English until a language has its own lang/<locale>/food.php (App\Support\FoodInfo): the page
     is offered to the search engines in the languages it is written in, and each text says its language. --}}
<x-indexing :languages="\App\Support\FoodInfo::languages()" />
@php($groups = \App\Support\FoodInfo::groups())
{{-- The heading of each group of tags (the keys are the values of restaurant_tags.type) --}}
@php($headings = [100 => __('Dishes'), 80 => __('Cuisines'), 40 => __('Kinds of place')])
<div id="content-unchained" class="foodInfo">
  <h1 id="foodTop">{{ __('Food Info') }}</h1>
  <p class="foodIntro">{{ __('Not sure what a dish is? Pick one, and find out before you order.') }}</p>

  @foreach ($groups as $group => $tags)
    <h2>{{ $headings[$group] }}</h2>
    <div class="foodTags">
      @foreach ($tags as $tag)
        <x-tag :tag="$tag" use="link" :href="'#'.\App\Support\FoodInfo::anchor($tag->label)" />
      @endforeach
    </div>
  @endforeach

  @foreach ($groups as $tags)
    @foreach ($tags as $tag)
      @php($description = \App\Support\FoodInfo::description($tag->label))
      <section class="foodEntry" id="{{ \App\Support\FoodInfo::anchor($tag->label) }}">
        <h3><x-tag :tag="$tag" /></h3>
        @if ($description)
          <p lang="{{ $description['lang'] }}">{{ $description['text'] }}</p>
        @endif
        <p class="foodLinks">
          <a href="{{ \App\Support\LocaleUrl::route('restaurants.main', ['tags' => $tag->label]) }}">{{ __('Show the restaurants') }}</a>
          <a href="#foodTop">{{ __('Back to the list') }}</a>
        </p>
      </section>
    @endforeach
  @endforeach
</div>
@endsection
