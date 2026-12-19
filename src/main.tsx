import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components/nav.css";
import "./styles/components/button.css";
import "./styles/components/card.css";
import "./styles/components/home.css";
import "./styles/components/tower.css";
import "./styles/components/floor.css";
import "./styles/components/pie.css";
import "./styles/components/shelf.css";
import "./styles/components/book.css";
import "./styles/components/notes.css";
import "./styles/components/search.css";
import "./styles/components/layout.css";
import "./styles/components/bookshelf.css";
import "./styles/components/reader.css";
import "./styles/components/media.css";
import "./styles/components/diagram.css";
import "./styles/components/online.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
