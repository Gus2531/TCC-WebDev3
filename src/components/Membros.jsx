import { useEffect, useState } from "react";
import { supabase } from "../lib/supaBaseClient";

function Membros({ user }) {
  const [membros, setMembros] = useState([]);
  const [usuariosOnline, setUsuariosOnline] = useState(new Set());

  useEffect(() => {
    if (!user?.id) return;

    let ativo = true;

    async function carregarMembros() {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, avatar_path")
        .order("username", { ascending: true });

      if (error) {
        console.error("Erro ao carregar usuários:", error.message);
        return;
      }

      if (ativo) {
        setMembros(data || []);
      }
    }

    carregarMembros();

    // Canal de presença: identifica quem está conectado
    const canalPresenca = supabase.channel("usuarios-online", {
      config: {
        presence: {
          key: user.id
        }
      }
    });

    canalPresenca.on("presence", { event: "sync" }, () => {
      const presencas = canalPresenca.presenceState();

      if (ativo) {
        setUsuariosOnline(new Set(Object.keys(presencas)));
      }
    });

    canalPresenca.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await canalPresenca.track({
          user_id: user.id,
          conectado_em: new Date().toISOString()
        });
      }
    });

    // Atualiza a lista quando um perfil é criado ou alterado
    const canalPerfis = supabase
      .channel("atualizacoes-perfis")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "profiles"
        },
        () => {
          carregarMembros();
        }
      )
      .subscribe();

    return () => {
      ativo = false;
      supabase.removeChannel(canalPresenca);
      supabase.removeChannel(canalPerfis);
    };
  }, [user?.id]);

  const online = membros.filter((membro) =>
    usuariosOnline.has(membro.id)
  );

  const offline = membros.filter((membro) =>
    !usuariosOnline.has(membro.id)
  );

  function obterAvatar(membro) {
    if (!membro.avatar_path) return null;

    return supabase.storage
      .from("avatars")
      .getPublicUrl(membro.avatar_path).data.publicUrl;
  }

  function renderizarMembro(membro, estaOnline) {
    const avatarUrl = obterAvatar(membro);

    return (
      <div className="member" key={membro.id}>
        <div className="member-avatar-container">
          <div className="member-avatar">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`Foto de ${membro.username}`}
              />
            ) : (
              (membro.username || "U").charAt(0).toUpperCase()
            )}
          </div>

          <span
            className={`member-status ${
              estaOnline ? "status-online" : "status-offline"
            }`}
            title={estaOnline ? "Online" : "Offline"}
          />
        </div>

        <div className="member-info">
          <strong>{membro.username || "Usuário"}</strong>
          <span className={estaOnline ? "online" : "offline"}>
            {estaOnline ? "Online" : "Offline"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <aside className="member-list">
      <h3>USUÁRIOS — {membros.length}</h3>

      <div className="member-group">
        <h4>ONLINE — {online.length}</h4>

        {online.map((membro) =>
          renderizarMembro(membro, true)
        )}

        {online.length === 0 && (
          <p className="empty-members">Ninguém online</p>
        )}
      </div>

      <div className="member-group">
        <h4>OFFLINE — {offline.length}</h4>

        {offline.map((membro) =>
          renderizarMembro(membro, false)
        )}

        {offline.length === 0 && (
          <p className="empty-members">Ninguém offline</p>
        )}
      </div>
    </aside>
  );
}

export default Membros;