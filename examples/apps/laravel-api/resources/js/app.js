import './../css/app.css';
import { showStatus } from './status';

showStatus('vite', import.meta.hot ? 'HMR connected' : 'static build');

fetch('/api/health')
  .then((response) => response.json())
  .then((data) => showStatus('api', `${data.status ?? 'ok'} · ${data.hostname ?? 'api'}`))
  .catch((error) => showStatus('api', `offline: ${error.message}`));

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', () => showStatus('vite', 'update received'));
}
