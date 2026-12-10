
import { useState, useEffect } from "react";
import { supabase } from "../lib/supaBaseClient";
import "./Usuario.css";

const paletas = [
  { id: "discord", nome: "Padrão", cor: "#5865f2", fundo: "#313338" },
  { id: "ocean", nome: "Azul", cor: "#2694c7", fundo: "#202c3b" },
  { id: "purple", nome: "Roxo", cor: "#9564db", fundo: "#30243d" },
  { id: "forest", nome: "Verde", cor: "#299b70", fundo: "#24372f" },
  { id: "red", nome: "Vermelho", cor: "#df555c", fundo: "#39272b" },
  { id: "light", nome: "Alternativo", cor: "#5865f2", fundo: "#e5e7eb" }
];

function Usuario({ onTemaChange }) {
  const [aberto, setAberto] = useState(false);
  const [abaAparencia, setAbaAparencia] = useState(false);
  const [perfil, setPerfil] = useState(null);
  const [nickname, setNickname] = useState("");
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [removerAvatar, setRemoverAvatar] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [salvandoTema, setSalvandoTema] = useState(false);

  useEffect(() => {
    async function carregarPerfil() {
      const { data: { user }, error: userError } =
        await supabase.auth.getUser();

      if (userError || !user) return;

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error) {
        console.error("Erro ao carregar perfil:", error.message);
        return;
      }

      setPerfil(data);
      setNickname(data.username);
    }

    carregarPerfil();
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function selecionarFoto(e) {
    const arquivo = e.target.files[0];

    if (!arquivo) return;

    if (!arquivo.type.startsWith("image/")) {
      alert("Selecione uma imagem.");
      return;
    }

    if (arquivo.size > 2 * 1024 * 1024) {
      alert("A imagem deve ter no máximo 2 MB.");
      return;
    }

    setFoto(arquivo);
    setPreview(URL.createObjectURL(arquivo));
    setRemoverAvatar(false);
  }

  async function salvarPerfil() {
    if (!nickname.trim()) {
      alert("O nickname não pode ficar vazio.");
      return;
    }

    setSalvando(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) throw new Error("Usuário não autenticado.");

      let avatarPath = removerAvatar ? null : perfil.avatar_path;

      if (foto) {
        const extensao = foto.name.split(".").pop().toLowerCase();
        const caminho = `${user.id}/avatar-${crypto.randomUUID()}.${extensao}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(caminho, foto, {
            contentType: foto.type
          });

        if (uploadError) throw uploadError;

        avatarPath = caminho;
      }

      const { data, error } = await supabase
        .from("profiles")
        .update({
          username: nickname.trim(),
          avatar_path: avatarPath,
          updated_at: new Date().toISOString()
        })
        .eq("id", user.id)
        .select()
        .single();

      if (error) throw error;

      setPerfil(data);
      setFoto(null);
      setPreview(null);
      setRemoverAvatar(false);
      setAberto(false);

    } catch (error) {
      console.error("Erro ao salvar perfil:", error.message);
      alert("Não foi possível salvar o perfil.");
    } finally {
      setSalvando(false);
    }
  }

  async function selecionarTema(novoTema) {
    if (salvandoTema || novoTema === perfil.theme) return;

    setSalvandoTema(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) throw new Error("Usuário não autenticado.");

      const { error } = await supabase
        .from("profiles")
        .update({
          theme: novoTema,
          updated_at: new Date().toISOString()
        })
        .eq("id", user.id);

      if (error) throw error;

      setPerfil(prev => ({
        ...prev,
        theme: novoTema
      }));

      onTemaChange?.(novoTema);

    } catch (error) {
      console.error("Erro ao salvar tema:", error.message);
      alert("Não foi possível alterar a paleta de cores.");
    } finally {
      setSalvandoTema(false);
    }
  }

  async function sairDaConta() {
    const confirmar = window.confirm(
      "Tem certeza que deseja sair da sua conta?"
    );

    if (!confirmar) return;

    setSaindo(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Erro ao sair da conta:", error.message);
      alert("Não foi possível sair da conta.");
      setSaindo(false);
      return;
    }

    setAberto(false);
  }

  if (!perfil) return null;

  const avatarUrl = preview || (
    removerAvatar
      ? null
      : perfil.avatar_path
        ? supabase.storage.from("avatars").getPublicUrl(perfil.avatar_path).data.publicUrl
        : null
  );

  return (
    <>
      <div
        className="user-area"
        onClick={() => {
          setAbaAparencia(false);
          setAberto(true);
        }}
      >
        <div className="user-avatar">
          {avatarUrl
            ? <img src={avatarUrl} alt="Foto de perfil" />
            : perfil.username.charAt(0).toUpperCase()
          }
        </div>

        <div className="user-info">
          <strong>{perfil.username}</strong>
          <span>{perfil.status}</span>
        </div>
      </div>

      {aberto && (
        <div
          className="profile-overlay"
          onClick={() => setAberto(false)}
        >
          <div
            className="profile-popup"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="profile-close"
              onClick={() => setAberto(false)}
            >
              ×
            </button>

            {abaAparencia ? (
              <>
                <button
                  className="appearance-back"
                  onClick={() => setAbaAparencia(false)}
                >
                  ← Voltar ao perfil
                </button>

                <h2>Paleta de cores</h2>
                <p className="appearance-description">
                  Escolha como deseja ver o aplicativo.
                  A alteração será salva na sua conta.
                </p>

                <div className="theme-options">
                  {paletas.map((paleta) => (
                    <button
                      key={paleta.id}
                      className={`theme-option ${
                        perfil.theme === paleta.id ? "selected" : ""
                      }`}
                      onClick={() => selecionarTema(paleta.id)}
                      disabled={salvandoTema}
                    >
                      <span
                        className="theme-preview"
                        style={{ backgroundColor: paleta.fundo }}
                      >
                        <span style={{ backgroundColor: paleta.cor }} />
                        <span />
                        <span />
                      </span>

                      <span className="theme-name">
                        {paleta.nome}
                      </span>

                      {perfil.theme === paleta.id && (
                        <span className="theme-check">✓</span>
                      )}
                    </button>
                  ))}
                </div>

                {salvandoTema && (
                  <p className="theme-saving">Salvando aparência...</p>
                )}
              </>
            ) : (
              <>
                <h2>Editar perfil</h2>

                <div className="profile-photo">
                  <div className="user-avatar large">
                    {avatarUrl
                      ? <img src={avatarUrl} alt="Foto de perfil" />
                      : perfil.username.charAt(0).toUpperCase()
                    }
                  </div>

                  <div className="photo-actions">
                    <label className="change-photo">
                      Alterar foto
                      <input
                        type="file"
                        accept="image/*"
                        onChange={selecionarFoto}
                        hidden
                      />
                    </label>

                    <button
                      className="remove-photo"
                      onClick={() => {
                        setFoto(null);
                        setPreview(null);
                        setRemoverAvatar(true);
                      }}
                      disabled={!foto && !perfil.avatar_path}
                    >
                      Remover foto
                    </button>
                  </div>
                </div>

                <label className="profile-label">
                  Nickname
                </label>

                <input
                  className="profile-input"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={32}
                  placeholder="Seu nickname"
                />

                <button
                  className="save-profile"
                  onClick={salvarPerfil}
                  disabled={salvando || saindo}
                >
                  {salvando ? "Salvando..." : "Salvar alterações"}
                </button>

                <button
                  className="appearance-button"
                  onClick={() => setAbaAparencia(true)}
                  disabled={salvando || saindo}
                >
                  <span>Paleta de cores</span>
                  <span>Personalizar →</span>
                </button>

                <div className="profile-divider"></div>

                <button
                  className="logout-button"
                  onClick={sairDaConta}
                  disabled={saindo || salvando}
                >
                  {saindo ? "Saindo..." : "Sair da conta"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default Usuario;
