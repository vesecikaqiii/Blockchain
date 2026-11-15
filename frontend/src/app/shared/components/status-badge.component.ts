import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { badgeClassForStatus } from '../status-labels';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="badgeClass">{{ label }}</span>`
})
export class StatusBadgeComponent {
  @Input({ required: true }) label = '';

  get badgeClass(): string {
    return badgeClassForStatus(this.label);
  }
}
