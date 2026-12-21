<script lang="ts">
  import { highlightSegments } from '../lib/quiz-engine';

  interface Props {
    text: string;
    terms?: string[];
  }

  let { text, terms = [] }: Props = $props();
  const segments = $derived(highlightSegments(text, terms));
</script>

{#each segments as seg}{#if seg.hit}<mark class="hl">{seg.text}</mark>{:else}{seg.text}{/if}{/each}
