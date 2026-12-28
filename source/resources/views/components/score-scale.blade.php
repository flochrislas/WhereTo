{{-- The scale of a score: what it measures, and the word of each value (App\Support\Scores).
     $key: the name of the score in the stylesheet (its colour). $levels: the words from 0, none for a number
     that is not a score (the price of a lunch). $current: the value of the place, marked in the scale; null in the
     legend of the list. $prefix: of the id; $closed: a panel of the details, shown when its tile is pressed.
     The closing comment is what the tests find the end of a scale by. --}}
@props(['key', 'title', 'label' => null, 'levels' => [], 'current' => null, 'prefix' => 'scale', 'closed' => false])
<div class="scalePanel {{ $key }}" id="{{ $prefix }}-{{ $key }}"@if ($closed) hidden @endif>
  <div class="scaleTitle">@if ($label !== null)<span class="scaleLabel">{{ $label }}</span> @endif{{ $title }}</div>
  @if ($levels !== [])
  <ol class="scaleLevels">
    @foreach ($levels as $value => $word)
    <li @if ($current !== null && (int) $current === $value) aria-current="true" @endif><span class="scaleValue">{{ $value }}</span> {{ $word }}</li>
    @endforeach
  </ol>
  @endif
</div><!-- /scalePanel -->
