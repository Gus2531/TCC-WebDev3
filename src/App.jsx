
import React, { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Usuario from './components/Usuario';
import Membros from './components/Membros';
import Home from './pages/Home';
import Login from './components/Login';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './App.css';
import { supabase } from "./lib/supaBaseClient";
import Canal from './pages/Canal';

function App() {
  const [user, setUser] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [tema, setTema] = useState("discord");

  useEffect(() => {
    if (!supabase) return;

    async function verificarUsuario() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error(error.message);
      }

      setUser(data.session?.user ?? null);
      setCarregando(false);
    }

    verificarUsuario();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function carregarTema() {
      if (!user) {
        setTema("discord");
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("theme")
        .eq("id", user.id)
        .single();

      if (error) {
        console.error("Erro ao carregar tema:", error.message);
        setTema("discord");
        return;
      }

      setTema(data?.theme || "discord");
    }

    carregarTema();
  }, [user?.id]);

  if (!supabase) {
    return (
      <main className="configuration-error">
        <section>
          <h1>Supabase não configurado ou desligado</h1>
          <p>Crie um arquivo <code>.env</code> na pasta do projeto com:</p>
          <pre>{`VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publicavel`}</pre>
          <p>
            Use os dados do seu Supabase e reinicie o servidor
            com <code>npm run dev</code>.
          </p>
        </section>
      </main>
    );
  }

  if (carregando) {
    return <p>Carregando...</p>;
  }

  if (!user) {
    return <Login onLogin={setUser} />;
  }

  return (
    <BrowserRouter>
      <div className="discord" data-theme={tema}>
        <Sidebar />

        <Usuario onTemaChange={setTema} />

        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/canal/:channelId" element={<Canal />} />
          </Routes>
        </main>

        <Membros user={user} />
      </div>
    </BrowserRouter>
  );
}

export default App;
