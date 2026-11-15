import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgIf } from '@angular/common';

@Component({
  selector: 'app-alert',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      *ngIf="message"
      class="alert"
      [class.alert-error]="type === 'error'"
      [class.alert-success]="type === 'success'"
      [class.alert-info]="type === 'info'"
      [attr.role]="type === 'error' ? 'alert' : 'status'"
      aria-live="polite"
    >
      {{ message }}
    </div>
  `
})
export class AlertComponent {
  @Input() message: string | null = null;
  @Input() type: 'error' | 'success' | 'info' = 'info';
}
