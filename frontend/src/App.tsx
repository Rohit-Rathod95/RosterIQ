import { useEffect, useState } from "react";
import { CalendarDays, Server, Bot, Workflow } from "lucide-react";
import api from "./services/api";

function App() {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    api
      .get("/health")
      .then((response) => {
        setStatus(
          response.data.status === "healthy"
            ? "Connected"
            : "Unhealthy"
        );
      })
      .catch(() => {
        setStatus("Disconnected");
      });
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="max-w-3xl w-full text-center">

        <CalendarDays
          size={64}
          className="mx-auto text-blue-500 mb-6"
        />

        <h1 className="text-5xl font-bold">
          RosterIQ
        </h1>

        <p className="text-slate-400 mt-4">
          Agentic AI Workforce Optimisation
          & Automation Platform
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-10">

          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <Server className="mx-auto mb-3 text-green-500" />
            <h2>Backend API</h2>

            <p className={
              status === "Connected"
                ? "text-green-500"
                : "text-yellow-500"
            }>
              {status}
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <Bot className="mx-auto mb-3 text-purple-500" />
            <h2>AI Workforce Agent</h2>
            <p className="text-slate-400">Pending</p>
          </div>

          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <Workflow className="mx-auto mb-3 text-orange-500" />
            <h2>n8n Automation</h2>
            <p className="text-slate-400">Pending</p>
          </div>

        </div>
      </div>
    </div>
  );
}

export default App;