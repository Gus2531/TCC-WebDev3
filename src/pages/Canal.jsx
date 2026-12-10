
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supaBaseClient";
import Chat from "../components/Chat";
import VoiceChannel from "../components/VoiceChannel";

function Canal() {
  const { channelId } = useParams();

  const [canal, setCanal] = useState(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;

    async function carregarCanal() {
      setCarregando(true);

      const { data, error } = await supabase
        .from("channels")
        .select("*")
        .eq("id", channelId)
        .single();

      if (!ativo) return;

      if (error) {
        console.error("Erro ao carregar canal:", error.message);
        setCanal(null);
      } else {
        setCanal(data);
      }

      setCarregando(false);
    }

    carregarCanal();

    return () => {
      ativo = false;
    };
  }, [channelId]);

  if (carregando) {
    return <p>Carregando canal...</p>;
  }

  if (!canal) {
    return <p>Canal não encontrado.</p>;
  }

  if (canal.type === "voice") {
    return (
      <VoiceChannel
        channelId={canal.id}
        nomeCanal={canal.name}
      />
    );
  }

  return (
    <Chat
      nomeChat={canal.name}
      descricao={canal.description || ""}
    />
  );
}

export default Canal;
