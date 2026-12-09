import { startApp } from './start.tsx';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

await startApp(root);
