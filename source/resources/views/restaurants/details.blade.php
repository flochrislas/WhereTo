<div id="resultsControl">
  @if (\App\Support\Standalone::offers($place->google_maps_link))
  <button class="sortButton"
    onclick="window.open('{{ $place->google_maps_link }}', '_blank')">
    {{ __('Google maps') }}</button>
  @endif
  @if (\App\Support\Standalone::offers($place->tabelog_link))
  <button class="sortButton"
    onclick="window.open('{{ $place->tabelog_link }}', '_blank')">
    Tabelog</button>
  @endif
  {{-- The stand-alone app (App\Support\Standalone) has no use for a button that opens nothing --}}
  @if (\App\Support\Standalone::offers($place->official_website))
  <button class="sortButton"
    onclick="window.open('{{ $place->official_website }}', '_blank')">
    {{ __('Website') }}</button>
  @endif
  {{-- Not in the stand-alone app: its pages have no address worth sharing --}}
  @if (\App\Support\Standalone::sharesUrls())
  <button class="sortButton"
    onclick="copyStringToClipboard('{{ \App\Support\LocaleUrl::share('restaurants.details.single', $place->id) }}')">
    {{ __('Copy URL') }}</button>
  @endif
  <button class="navButton" onclick="hideDetails()">{{ __('BACK') }}</button>
</div>

{{-- lang="en": the name, type, location and notes are English, but for the Japanese name shown first on a Japanese page when the place has one (doc/12-multilingual-ui.md) --}}
<div id="detailTitle" class="detailRow">
    {{-- On a Japanese page, the Japanese name first when the place has one; only the English name is lang="en" --}}
    @php($translatedName = $place->translatedName(app()->getLocale()))
    @if ($translatedName === null)
      <div id="detailName" class="detail" detailId="{{ $place->id }}" lang="en"><div>{{ $place->name }}</div></div>
    @else
      <div id="detailName" class="detail" detailId="{{ $place->id }}"><div>{{ $translatedName }} <span lang="en">{{ $place->name }}</span></div></div>
    @endif
    <div id="detailType" class="detail" lang="en"><div>{{ $place->type }}</div></div>
    <div id="detailLocation" class="detail" lang="en"><div>{{ $place->location }}</div></div>
</div>

{{-- The price and the five scores. Each tile is a button that opens, under the row, what its number means: the
     scale of the score with the value of this place marked (App\Support\Scores, whereto.js toggleScale).
     One panel at a time; they are in the page, so the standalone page and the stand-alone app have them too. --}}
@php($scales = \App\Support\Scores::restaurant())
<div class="detailRow">
    <button type="button" class="detail cost"
            data-scale="cost" aria-expanded="false" aria-controls="scale-cost">
      <span>{{ $place->lunch_price }}&yen;</span>
    </button>
    @foreach ($scales as $key => $scale)
    <button type="button" class="detail score {{ $key }}"
            data-scale="{{ $key }}" aria-expanded="false" aria-controls="scale-{{ $key }}">
      <span class="label">{{ $scale['label'] }}</span>
      <span class="grade">{{ $place->{$scale['column']} }}/{{ count($scale['levels']) - 1 }}</span>
    </button>
    @endforeach
</div>
<div class="scalePanels">
    <x-score-scale key="cost" :title="__('Estimated price for a lunch')" closed />
    @foreach ($scales as $key => $scale)
    <x-score-scale :key="$key" :title="$scale['title']" :levels="$scale['levels']" :current="$place->{$scale['column']}" closed />
    @endforeach
</div>

<div class="detailRow">
    <div class="detail border15"
         overlay="{{ __('Main point') }}">
    <span lang="en">{{ $place->points }}</span></div>
</div>

<div class="detailRow">
    <div class="detail"
         overlay="{{ __('Personal experience') }}">
      <span lang="en">{{ $place->experience }}</span>
    </div>
</div>

<div class="detailRow">
  <div class="detail">
  @foreach ($place->otherTags() as $placeTag)
      {{-- $tagUse: set by the standalone page, which has no filter to add a tag to --}}
      <x-tag :tag="$placeTag" :use="$tagUse ?? 'details'" />
  @endforeach
  </div>
</div>

{{-- The payment methods, from Tabelog (doc/20-payment-methods.md). A place that was looked up and takes none says
     it is most likely cash only; a place nobody looked up has no row --}}
@php($paymentTags = $place->paymentTags())
@if ($paymentTags->isNotEmpty() || $place->isProbablyCashOnly())
<div class="detailRow">
  <div class="detail payment" role="group" aria-label="{{ __('Payment') }}"
       overlay="{{ __('Payment') }}">
  @forelse ($paymentTags as $placeTag)
      {{-- A method is not in the filter: plain text. A kind of payment is, and selects itself there --}}
      <x-tag :tag="$placeTag" :use="$placeTag->inFilter() ? ($tagUse ?? 'details') : 'static'" />
  @empty
      {{-- The warning sign is a symbol of the sprite of the tag icons (doc/13-tag-icons.md), though not the icon of a tag --}}
      <span class="cashOnly"><svg class="tagIcon" aria-hidden="true" focusable="false"><use href="{{ \App\Support\Tags::sprite() }}#warning"/></svg>{{ __('Probably cash only.') }}</span>
  @endforelse
  </div>
</div>
@endif

@if ($place->visited != 1)
  <div class="mysteryDot"> . </div>
@endif
