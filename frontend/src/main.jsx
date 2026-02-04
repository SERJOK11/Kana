import React from 'react';
import ReactDOM from 'react-dom/client';
import { AssistantProvider } from './context/AssistantContext';
import App from './App';
import WidgetApp from './WidgetApp';
import './index.css';

const isWidget = new URLSearchParams(window.location.search).get('widget') === '1';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AssistantProvider>
      {isWidget ? <WidgetApp /> : <App />}
    </AssistantProvider>
  </React.StrictMode>
);
