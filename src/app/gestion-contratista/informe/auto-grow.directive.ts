import { afterNextRender, Directive, effect, ElementRef, HostListener, input } from '@angular/core';

@Directive({
  selector: 'textarea[appAutoGrow]',
  standalone: true,
})
export class AutoGrowDirective {
  readonly appAutoGrow = input<string>('');

  private readonly el: HTMLTextAreaElement;

  constructor(ref: ElementRef<HTMLTextAreaElement>) {
    this.el = ref.nativeElement;
    afterNextRender(() => this.resize());
    effect(() => {
      this.appAutoGrow();
      this.resize();
    });
  }

  @HostListener('input')
  onInput(): void {
    this.resize();
  }

  private resize(): void {
    const el = this.el;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + (el.offsetHeight - el.clientHeight)}px`;
  }
}
