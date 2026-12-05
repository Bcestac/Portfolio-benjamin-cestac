import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-tech-badge',
  template: '{{ name() }}',
  styleUrl: './tech-badge.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TechBadge {
  readonly name = input.required<string>();
}
