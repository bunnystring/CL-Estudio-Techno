import './styles.css';
import { App } from './ui/app';

const app = new App();

// Acceso para depurar desde la consola del navegador.
declare global { interface Window { estudio: App } }
window.estudio = app;
