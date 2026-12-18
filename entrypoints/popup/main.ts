import './style.css';
import { Popup } from '../../src/ui/popup';

const root = document.getElementById('app');
if (root) void new Popup(root).start();
