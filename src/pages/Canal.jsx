
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supaBaseClient";
import Chat from "../components/Chat";

function Canal() {
  const { channelId } = useParams();
  const [canal, setCanal] = useState(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function carregarCanal() {
      const { data, error } = await supabase
        .from("channels")
        .select("*")
        .eq("id", channelId)
        .single();

      if (error) {
        console.error("Erro ao carregar canal:", error.message);
        setCanal(null);
      } else {
        setCanal(data);
      }

      setCarregando(false);
    }

    carregarCanal();
  }, [channelId]);

  if (carregando) return <p>Carregando canal...</p>;

  if (!canal) return <p>Canal não encontrado.</p>;

  if (canal.type !== "text") {
    return <p>Este é um canal de voz. A funcionalidade de voz será implementada separadamente.</p>;
  }

  return (
    <Chat
      nomeChat={canal.name}
      descricao={canal.description || ""}
    />
  );
}

export default Canal;
