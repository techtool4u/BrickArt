import './styles.css';
import { App } from './app';

const app = new App();
void app.start();
(window as unknown as { mosaic: App }).mosaic = app; // handy for debugging in the console
