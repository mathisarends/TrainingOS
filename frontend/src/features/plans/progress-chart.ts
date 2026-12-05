import { html, nothing } from 'lit';
import { formatNumber } from '../../shared/ui';
export function progressChart(values: number[], targets?: string[]) {
  return html`<div class="progress-chart">
    ${values.map((v, i) => html`<div><small>${formatNumber(v)}</small><i style=${'height:' + Math.max(8, (v - 5) * 20) + 'px'}></i><small>W${i + 1}</small>${targets ? html`<small>${targets[i]}</small>` : nothing}</div>`)}
  </div>`;
}
