import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Isolation boundary for the Pokémon TCG look (dark slate play mat, red/yellow brand). */
@Component({
  selector: 'pk-frame',
  template: '<ng-content />',
  styleUrl: './pk-frame.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PkFrame {}
