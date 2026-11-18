import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-empty-route',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '',
})
export class EmptyRouteComponent {}
