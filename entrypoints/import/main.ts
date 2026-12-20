import '../popup/style.css';
import './style.css';
import { startImport } from '../../src/ui/importer';

const root = document.getElementById('importer');
if (root) void startImport(root);
