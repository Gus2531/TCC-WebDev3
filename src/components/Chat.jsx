
import { useState, useEffect } from "react";
import { supabase } from "../lib/supaBaseClient";
import "./Chat.css";

function Chat({ nomeChat, descricao }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState([]);
  const [arquivos, setArquivos] = useState([]);
  const [editandoId, setEditandoId] = useState(null);
  const [textoEdicao, setTextoEdicao] = useState("");
  const [currentUserId, setCurrentUserId] = useState(null);
  const [menuMensagem, setMenuMensagem] = useState(null);
  const [respondendoMensagem, setRespondendoMensagem] = useState(null);

  function abrirMenu(e, mensagem) {
    e.preventDefault();

    setMenuMensagem({
      id: mensagem.id,
      x: Math.min(e.clientX, window.innerWidth - 200),
      y: Math.min(e.clientY, window.innerHeight - 150)
    });
  }

  useEffect(() => {
    async function carregarMensagens() {
      const { data: { user }, error: userError } =
        await supabase.auth.getUser();

      if (userError || !user) {
        console.error("Usuário não autenticado.");
        return;
      }

      setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("channel_name", nomeChat)
        .order("created_at", { ascending: true });

      if (error) {
        console.error("Erro ao carregar mensagens:", error.message);
        return;
      }

      const userIds = [
        ...new Set(data.map((mensagem) => mensagem.user_id))
      ];

      const { data: perfis, error: perfilError } = await supabase
        .from("profiles")
        .select("id, username, avatar_path")
        .in("id", userIds);

      if (perfilError) {
        console.error("Erro ao carregar perfis:", perfilError.message);
      }

      const perfisPorId = Object.fromEntries(
        (perfis || []).map((perfil) => [
          perfil.id,
          {
            username: perfil.username,
            avatarUrl: perfil.avatar_path
              ? supabase.storage
                  .from("avatars")
                  .getPublicUrl(perfil.avatar_path).data.publicUrl
              : null
          }
        ])
      );

      const mensagensComAnexos = await Promise.all(
        data.map(async (mensagem) => {
          const { data: anexos, error: anexoError } = await supabase
            .from("attachments")
            .select("*")
            .eq("message_id", mensagem.id);

          if (anexoError) {
            console.error("Erro ao carregar anexos:", anexoError.message);
          }

          const arquivosMensagem = await Promise.all(
            (anexos || []).map(async (anexo) => {
              const { data: urlData, error: urlError } =
                await supabase.storage
                  .from("chat-files")
                  .createSignedUrl(anexo.file_path, 3600);

              if (urlError) {
                console.error("Erro ao criar URL:", urlError.message);
                return null;
              }

              return {
                nome: anexo.file_name,
                tipo: anexo.file_type.startsWith("image/")
                  ? "imagem"
                  : anexo.file_type.startsWith("video/")
                  ? "video"
                  : "arquivo",
                url: urlData.signedUrl,
                caminho: anexo.file_path
              };
            })
          );

          return {
            id: mensagem.id,
            texto: mensagem.content,
            arquivos: arquivosMensagem.filter(Boolean),
            user_id: mensagem.user_id,
            created_at: mensagem.created_at,
            reply_to: mensagem.reply_to,
            is_pinned: mensagem.is_pinned,
            edited_at: mensagem.edited_at,
            username: perfisPorId[mensagem.user_id]?.username || "Usuário",
            avatarUrl: perfisPorId[mensagem.user_id]?.avatarUrl || null
          };
        })
      );

      setMessage(mensagensComAnexos);
    }

    carregarMensagens();
  }, [nomeChat]);

  function selecionarArquivos(e) {
    const novosArquivos = Array.from(e.target.files).map((arquivo) => ({
      arquivo,
      url: URL.createObjectURL(arquivo),
      nome: arquivo.name,
      tipo: arquivo.type.startsWith("image/")
        ? "imagem"
        : arquivo.type.startsWith("video/")
        ? "video"
        : "arquivo"
    }));

    setArquivos((anteriores) => [...anteriores, ...novosArquivos]);
    e.target.value = "";
  }

  function removerArquivo(index) {
    setArquivos((anteriores) => {
      const atualizado = [...anteriores];

      URL.revokeObjectURL(atualizado[index].url);
      atualizado.splice(index, 1);

      return atualizado;
    });
  }

  async function enviarMensagem() {
    if (text.trim() === "" && arquivos.length === 0) return;

    const { data: { user }, error: userError } =
      await supabase.auth.getUser();

    if (userError || !user) {
      console.error("Usuário não autenticado.");
      return;
    }

    const { data: perfil, error: perfilError } = await supabase
      .from("profiles")
      .select("username, avatar_path")
      .eq("id", user.id)
      .single();

    if (perfilError) {
      console.error("Erro ao buscar perfil:", perfilError.message);
      return;
    }

    const avatarUrl = perfil.avatar_path
      ? supabase.storage
          .from("avatars")
          .getPublicUrl(perfil.avatar_path).data.publicUrl
      : null;

    const { data: mensagem, error: mensagemError } =
      await supabase
        .from("messages")
        .insert({
          user_id: user.id,
          channel_name: nomeChat,
          content: text.trim(),
          reply_to: respondendoMensagem?.id || null
        })
        .select()
        .single();

    if (mensagemError) {
      console.error("Erro ao salvar mensagem:", mensagemError.message);
      return;
    }

    const anexosSalvos = [];

    for (const item of arquivos) {
      const nomeArquivo = item.nome.replace(/[^\w.-]/g, "_");

      const caminho =
        `${user.id}/${nomeChat}/${crypto.randomUUID()}-${nomeArquivo}`;

      const { error: uploadError } = await supabase.storage
        .from("chat-files")
        .upload(caminho, item.arquivo, {
          contentType: item.arquivo.type
        });

      if (uploadError) {
        console.error("Erro ao enviar arquivo:", uploadError.message);
        continue;
      }

      const { data: anexo, error: anexoError } =
        await supabase
          .from("attachments")
          .insert({
            message_id: mensagem.id,
            file_name: item.nome,
            file_type: item.arquivo.type,
            file_path: caminho
          })
          .select()
          .single();

      if (anexoError) {
        console.error("Erro ao registrar anexo:", anexoError.message);
        continue;
      }

      const { data: urlData, error: urlError } =
        await supabase.storage
          .from("chat-files")
          .createSignedUrl(caminho, 3600);

      if (urlError) {
        console.error("Erro ao criar URL:", urlError.message);
        continue;
      }

      anexosSalvos.push({
        nome: anexo.file_name,
        tipo: item.tipo,
        url: urlData.signedUrl,
        caminho: anexo.file_path
      });
    }

    setMessage((mensagens) => [
      ...mensagens,
      {
        id: mensagem.id,
        texto: mensagem.content,
        arquivos: anexosSalvos,
        user_id: mensagem.user_id,
        created_at: mensagem.created_at,
        reply_to: mensagem.reply_to,
        is_pinned: mensagem.is_pinned,
        edited_at: mensagem.edited_at,
        username: perfil.username,
        avatarUrl
      }
    ]);

    setText("");
    setRespondendoMensagem(null);

    arquivos.forEach((item) => URL.revokeObjectURL(item.url));
    setArquivos([]);
  }

  function iniciarEdicao(mensagem) {
    if (mensagem.user_id !== currentUserId) return;

    setEditandoId(mensagem.id);
    setTextoEdicao(mensagem.texto);
  }

  function iniciarResposta(mensagem) {
    setRespondendoMensagem(mensagem);
    setMenuMensagem(null);
  }

  async function salvarEdicao(id) {
    if (!textoEdicao.trim()) return;

    const mensagemOriginal = message.find(
      (mensagem) => mensagem.id === id
    );

    if (!mensagemOriginal || mensagemOriginal.user_id !== currentUserId) {
      console.error("Você não pode editar esta mensagem.");
      return;
    }

    const { data, error } = await supabase
      .from("messages")
      .update({
        content: textoEdicao.trim(),
        edited_at: new Date().toISOString()
      })
      .eq("id", id)
      .eq("user_id", currentUserId)
      .select()
      .single();

    if (error) {
      console.error("Erro ao editar mensagem:", error.message);
      return;
    }

    setMessage((mensagens) =>
      mensagens.map((mensagem) =>
        mensagem.id === id
          ? {
              ...mensagem,
              texto: data.content,
              edited_at: data.edited_at
            }
          : mensagem
      )
    );

    setEditandoId(null);
    setTextoEdicao("");
  }

  async function excluirMensagem(id) {
    const mensagemOriginal = message.find(
      (mensagem) => mensagem.id === id
    );

    if (!mensagemOriginal || mensagemOriginal.user_id !== currentUserId) {
      console.error("Você não pode apagar esta mensagem.");
      setMenuMensagem(null);
      return;
    }

    const confirmar = window.confirm(
      "Tem certeza que deseja apagar esta mensagem?"
    );

    if (!confirmar) return;

    const { data: anexos, error: anexosError } = await supabase
      .from("attachments")
      .select("file_path")
      .eq("message_id", id);

    if (anexosError) {
      console.error("Erro ao buscar anexos:", anexosError.message);
      return;
    }

    if (anexos && anexos.length > 0) {
      const caminhos = anexos.map((anexo) => anexo.file_path);

      const { error: storageError } = await supabase.storage
        .from("chat-files")
        .remove(caminhos);

      if (storageError) {
        console.error("Erro ao excluir arquivos:", storageError.message);
        return;
      }
    }

    const { error } = await supabase
      .from("messages")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUserId);

    if (error) {
      console.error("Erro ao excluir mensagem:", error.message);
      return;
    }

    setMessage((mensagens) =>
      mensagens.filter((mensagem) => mensagem.id !== id)
    );

    setMenuMensagem(null);
  }

  const mensagemSelecionada = menuMensagem
    ? message.find((mensagem) => mensagem.id === menuMensagem.id)
    : null;

  const podeGerenciarMensagem =
    mensagemSelecionada?.user_id === currentUserId;

  return (
    <main className="chat">
      {menuMensagem && mensagemSelecionada && (
        <div
          className="context-overlay"
          onClick={() => setMenuMensagem(null)}
        >
          <div
            className="context-menu"
            style={{
              left: menuMensagem.x,
              top: menuMensagem.y
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {podeGerenciarMensagem && (
              <>
                <button
                  onClick={() => {
                    iniciarEdicao(mensagemSelecionada);
                    setMenuMensagem(null);
                  }}
                >
                  <span>✏️</span> Editar mensagem
                </button>

                <button
                  className="delete-option"
                  onClick={() => excluirMensagem(menuMensagem.id)}
                >
                  <span>🗑️</span> Apagar mensagem
                </button>
              </>
            )}

            <button
              onClick={() => iniciarResposta(mensagemSelecionada)}
            >
              <span>↩️</span> Responder mensagem
            </button>
          </div>
        </div>
      )}

      <header className="chat-header">
        <h2>#{nomeChat}</h2>
        <p>{descricao}</p>
      </header>

      <div className="messages">
        {message.length === 0 ? (
          <div className="welcome-message">
            <h1>Bem-vindo ao #{nomeChat}!</h1>
            <p>Este é o começo do seu servidor local.</p>
          </div>
        ) : (
          message.map((mensagem) => (
            <div
              className="message"
              key={mensagem.id}
              onContextMenu={(e) => abrirMenu(e, mensagem)}
            >
              {mensagem.user_id === currentUserId && (
                <div className="message-actions">
                  <button
                    title="Mais opções"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();

                      setMenuMensagem({
                        id: mensagem.id,
                        x: rect.right,
                        y: rect.bottom + 5
                      });
                    }}
                  >
                    ⋯
                  </button>
                </div>
              )}

              <div className="message-author">
                <div className="message-avatar">
                  {mensagem.avatarUrl ? (
                    <img
                      src={mensagem.avatarUrl}
                      alt="Foto de perfil"
                    />
                  ) : (
                    (mensagem.username || "U").charAt(0).toUpperCase()
                  )}
                </div>

                <div className="message-author">
                  <strong>{mensagem.username || "Usuário"}</strong>

                  <span className="message-date">
                    {mensagem.created_at
                      ? new Date(mensagem.created_at).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </div>
              </div>

              {mensagem.reply_to && (
                <div className="reply-reference">
                  <span>↩ Respondendo a:</span>

                  <p>
                    {message.find(
                      (m) => m.id === mensagem.reply_to
                    )?.texto || "Mensagem original"}
                  </p>
                </div>
              )}

              {editandoId === mensagem.id ? (
                <div className="message-edit">
                  <input
                    type="text"
                    value={textoEdicao}
                    onChange={(e) => setTextoEdicao(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") salvarEdicao(mensagem.id);
                      if (e.key === "Escape") setEditandoId(null);
                    }}
                    autoFocus
                  />

                  <button onClick={() => salvarEdicao(mensagem.id)}>
                    Salvar
                  </button>

                  <button onClick={() => setEditandoId(null)}>
                    Cancelar
                  </button>
                </div>
              ) : (
                mensagem.texto && (
                  <p>
                    {mensagem.texto}
                    {mensagem.edited_at && (
                      <small className="edited-label"> (editada)</small>
                    )}
                  </p>
                )
              )}

              <div className="message-files">
                {mensagem.arquivos.map((item, i) => (
                  <div key={i}>
                    {item.tipo === "imagem" && (
                      <img
                        src={item.url}
                        alt={item.nome}
                        className="chat-image"
                      />
                    )}

                    {item.tipo === "video" && (
                      <video
                        src={item.url}
                        controls
                        className="chat-video"
                      />
                    )}

                    {item.tipo === "arquivo" && (
                      <a href={item.url} download={item.nome}>
                        📎 {item.nome}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="message-input">
        {respondendoMensagem && (
          <div className="reply-preview">
            <span>
              Respondendo a: <strong>{respondendoMensagem.username || "Usuário"}</strong>
            </span>

            <p>
              {respondendoMensagem.texto || "Anexo"}
            </p>

            <button onClick={() => setRespondendoMensagem(null)}>
              ×
            </button>
          </div>
        )}

        {arquivos.length > 0 && (
          <div className="file-preview">
            {arquivos.map((item, index) => (
              <div className="preview-item" key={index}>
                {item.tipo === "imagem" && (
                  <img src={item.url} alt={item.nome} />
                )}

                {item.tipo === "video" && (
                  <video src={item.url} />
                )}

                {item.tipo === "arquivo" && (
                  <span>📎 {item.nome}</span>
                )}

                <button onClick={() => removerArquivo(index)}>
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="message-composer">
          <label className="file-button" title="Anexar arquivo">
            +
            <input
              type="file"
              accept="image/*,video/*,.pdf,.txt,.doc,.docx"
              multiple
              onChange={selecionarArquivos}
            />
          </label>

          <input
            type="text"
            placeholder={`Enviar mensagem em #${nomeChat}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") enviarMensagem();
            }}
          />
        </div>
      </div>
    </main>
  );
}

export default Chat;
