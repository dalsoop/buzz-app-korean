// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { AgentPortrait } from "../../src/bundled/agents/AgentCard";
import { knowServers } from "../../src/shared/outside-media";
import "../../src/shared/styles/globals.css";

// The reader's own server, whose pictures load by themselves.
knowServers(["https://images.example"]);

const loadedPicture = "https://images.example/custom-agent-portrait.png";
const brokenPicture = "https://images.example/broken-agent-portrait.png";

function Fixture() {
  const [picture, setPicture] = useState(loadedPicture);
  return (
    <main style={{ padding: 40 }}>
      <button type="button" onClick={() => setPicture(brokenPicture)}>
        Use broken portrait
      </button>
      <section aria-label="Custom agent portrait">
        <div style={{ width: 96, height: 96 }}>
          <AgentPortrait agent={{ name: "Kettle", picture }} />
        </div>
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
