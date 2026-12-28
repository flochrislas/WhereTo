<div id="resultsTop">

  <!-- buttons -->
  <div id="resultsControl">
    <button class="sortButton" data-order-by="ratings" aria-pressed="false" onclick="refreshResults('ratings')">
      {{ __('Best first') }}</button>
    <button class="sortButton" data-order-by="cost" aria-pressed="false" onclick="refreshResults('cost')">
      {{ __('Cost first') }}</button>
    <button class="sortButton" data-order-by="distance" aria-pressed="false" onclick="refreshResults('distance')">
      {{ __('Near first') }}</button>
    <button class="navButton" onclick="showFilter()">{{ __('Show Filters') }}</button>
  </div>

  <!-- fixed labels. The score columns use the same words as the details ("Lunch", "Place"), in lower case by the
       stylesheet: one translation per meaning ("Place" is the score of the place, 雰囲気, not a location) -->
    <div class="resultTable">
      <div class="resultRow header">
        <div class="resultCell nameAndType">
          <div class="label inline" style="color: var(--color-name);">{{ __('Name') }}</div>
          <div class="label inline" style="color: var(--color-txt-default);">&</div>
          <div class="label inline" style="color: var(--color-type);">{{ __('Type') }}</div>
          {{-- What the columns mean: the legend below, opened by whereto.js (showScoreLegend) --}}
          <button type="button" id="scoreLegendButton" class="legendButton" aria-haspopup="dialog" aria-label="{{ __('What the scores mean') }}" onclick="showScoreLegend()">?</button>
        </div>
        <div class="resultCell distance centerContent">
          <div class="label distanceAdjust" style="color: var(--color-dst);">{{ __('dst.') }}</div>
        </div>
        <div class="resultCell centerContent">
          <div class="label fourDigitsAdjust" style="color: var(--color-cost);">{{ __('cost') }}</div>
        </div>
        <div class="resultCell centerContent">
          <div class="label" style="color: var(--color-lunch);">{{ __('Lunch') }}</div>
        </div>
        <div class="resultCell centerContent">
          <div class="label" style="color: var(--color-food);">{{ __('Food') }}</div>
        </div>
        <div class="resultCell centerContent">
          <div class="label" style="color: var(--color-place);">{{ __('Place') }}</div>
        </div>
        <!--
        <div class="resultCell centerContent">
          <div class="label" style="color: var(--color-price);">price</div>
        </div> -->
        <!--
        <div class="resultCell centerContent">
          <div class="label" style="color: var(--color-date);">date</div>
        </div> -->
      </div>
    </div>

    {{-- The legend of the columns: the two numbers that are not scores, then the scale of every score of a
         restaurant (the list shows three of them, the details all five). A <dialog>: the browser gives it the
         Escape key and keeps the focus inside; a sheet at the bottom of a phone, a box on a wide screen. --}}
    <dialog id="scoreLegend" aria-labelledby="scoreLegendTitle">
      {{-- The body fills the dialog, so a click on the dialog itself is a click on the dimmed page around it --}}
      <div class="legendBody">
      <div class="legendHeader">
        <h2 id="scoreLegendTitle">{{ __('What the scores mean') }}</h2>
        <button type="button" class="legendClose" aria-label="{{ __('Close') }}" onclick="closeScoreLegend()">&times;</button>
      </div>
      <x-score-scale key="dst" prefix="legend" :label="__('dst.')" :title="__('Walking time, in minutes')" />
      <x-score-scale key="cost" prefix="legend" :label="__('cost')" :title="__('Estimated price for a lunch')" />
      @foreach (\App\Support\Scores::restaurant() as $key => $scale)
      <x-score-scale :key="$key" prefix="legend" :label="$scale['label']" :title="$scale['title']" :levels="$scale['levels']" />
      @endforeach
      </div>
    </dialog>
  </div>

<!-- data -->
<!-- aria-live: screen readers announce the new results when they arrive -->
<!-- The default list is already here (rendered by the server, distances from the station): time="1" tells the
     JavaScript it does not need to load it, only to refresh it once the position is known -->
<div id="results" loading="none" time="1" aria-live="polite">
  @include('restaurants.results-data')
</div>
