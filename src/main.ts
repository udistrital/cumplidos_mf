import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Punto de entrada para desarrollo suelto (sin single-spa).
// Para montar en el Root, usar main.single-spa.ts.
bootstrapApplication(App, appConfig).catch(console.error);
