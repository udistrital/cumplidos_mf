import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { fromEvent, Subject, takeUntil } from 'rxjs';

const DEFAULT_LANG = 'es';
const COOKIE_KEY = 'lang';

function getLangCookie(): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${COOKIE_KEY}=`));
  return match ? (match.split('=')[1] ?? null) : null;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App implements OnInit, OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly destroy$ = new Subject<void>();

  constructor() {
    this.translate.addLangs(['es', 'en']);
    this.translate.setDefaultLang(DEFAULT_LANG);
  }

  ngOnInit(): void {
    // Leer el idioma activo de la cookie que escribe el Core.
    this.translate.use(getLangCookie() ?? DEFAULT_LANG);

    // Escuchar el evento que el Core despacha al cambiar el selector de idioma.
    fromEvent<CustomEvent>(window, 'lang')
      .pipe(takeUntil(this.destroy$))
      .subscribe((event) => {
        const lang = event.detail?.answer as string | undefined;
        if (lang && lang !== this.translate.currentLang) {
          this.translate.use(lang);
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
