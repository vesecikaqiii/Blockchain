import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty">
      <h3>{{ title }}</h3>
      <p>{{ description }}</p>
      <ng-content></ng-content>
    </div>
  `,
  styles: [
    `
      .empty {
        text-align: center;
        padding: 28px 12px;
        color: var(--color-muted);
        border: 1px dashed var(--color-border);
        border-radius: var(--radius);
      }

      h3 {
        color: var(--color-text);
      }

      p {
        margin: 0 0 12px;
      }
    `
  ]
})
export class EmptyStateComponent {
  @Input() title = 'Nothing here yet';
  @Input() description = '';
}
