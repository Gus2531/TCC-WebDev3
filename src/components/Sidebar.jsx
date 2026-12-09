
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supaBaseClient";

function Sidebar() {
  const [categorias, setCategorias] = useState([]);
  const [canais, setCanais] = useState([]);
  const [userId, setUserId] = useState(null);
  const [menuContexto, setMenuContexto] = useState(null);

  const navigate = useNavigate();

  async function carregarDados() {
    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser();

    if (userError || !user) return;

    setUserId(user.id);

    const { data: categoriasData, error: erroCategorias } =
      await supabase
        .from("categories")
        .select("*")
        .order("position");

    const { data: canaisData, error: erroCanais } =
      await supabase
        .from("channels")
        .select("*")
        .order("position");

    if (erroCategorias || erroCanais) {
      console.error(
        "Erro ao carregar Sidebar:",
        erroCategorias?.message || erroCanais?.message
      );
      return;
    }

    setCategorias(categoriasData || []);
    setCanais(canaisData || []);
  }

  useEffect(() => {
    carregarDados();
  }, []);

  // MENU DE CONTEXTO

  function abrirMenuContexto(e, tipo, item = null) {
    e.preventDefault();

    setMenuContexto({
      x: Math.min(e.clientX, window.innerWidth - 210),
      y: Math.min(e.clientY, window.innerHeight - 180),
      tipo,
      item
    });
  }

  function fecharMenuContexto() {
    setMenuContexto(null);
  }

  // CATEGORIAS

  async function criarCategoria() {
    const nome = prompt("Nome da nova categoria:");

    if (!nome?.trim()) return;

    const { error } = await supabase
      .from("categories")
      .insert({ name: nome.trim() });

    if (error) {
      alert("Erro ao criar categoria: " + error.message);
      return;
    }

    carregarDados();
  }

  async function editarCategoria(categoria) {
    const nome = prompt("Novo nome:", categoria.name);

    if (!nome?.trim()) return;

    const { error } = await supabase
      .from("categories")
      .update({ name: nome.trim() })
      .eq("id", categoria.id);

    if (error) {
      alert("Erro ao editar categoria: " + error.message);
      return;
    }

    carregarDados();
  }

  async function excluirCategoria(categoria) {
    const confirmar = confirm(
      `Excluir a categoria "${categoria.name}"? Os canais serão mantidos sem categoria.`
    );

    if (!confirmar) return;

    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", categoria.id);

    if (error) {
      alert("Erro ao excluir categoria: " + error.message);
      return;
    }

    carregarDados();
  }

  // CANAIS

  async function criarCanal(categoryId, type = "text") {
    const nome = prompt(
      type === "voice"
        ? "Nome do canal de voz:"
        : "Nome do canal de texto:"
    );

    if (!nome?.trim()) return;

    let descricao = "";

    if (type === "text") {
      const resposta = prompt("Descrição do canal:");

      if (resposta === null) return;

      descricao = resposta.trim();
    }

    const { error } = await supabase
      .from("channels")
      .insert({
        name: nome.trim(),
        description: descricao,
        category_id: categoryId,
        type
      });

    if (error) {
      alert("Erro ao criar canal: " + error.message);
      return;
    }

    carregarDados();
  }

  async function editarCanal(canal) {
    const nome = prompt("Novo nome:", canal.name);

    if (!nome?.trim()) return;

    const descricao = prompt(
      "Nova descrição:",
      canal.description || ""
    );

    if (descricao === null) return;

    const { error } = await supabase
      .from("channels")
      .update({
        name: nome.trim(),
        description: descricao.trim()
      })
      .eq("id", canal.id);

    if (error) {
      alert("Erro ao editar canal: " + error.message);
      return;
    }

    carregarDados();
  }

  async function excluirCanal(canal) {
    const confirmar = confirm(
      `Tem certeza que deseja excluir o canal "${canal.name}"?`
    );

    if (!confirmar) return;

    const { error } = await supabase
      .from("channels")
      .delete()
      .eq("id", canal.id);

    if (error) {
      alert("Erro ao excluir canal: " + error.message);
      return;
    }

    carregarDados();
  }

  // RENDERIZAR CANAL

  function renderizarCanal(canal) {
    return (
      <div
        className="channel"
        key={canal.id}
        onContextMenu={(e) =>
          abrirMenuContexto(e, "canal", canal)
        }
      >
        <span
          className="channel-name"
          onClick={() => {
            if (canal.type === "text") {
              navigate(`/canal/${canal.id}`);
            }
          }}
        >
          {canal.type === "voice" ? "🔊" : "#"} {canal.name}
        </span>
      </div>
    );
  }

  return (
    <aside
      className="sidebar"
      onContextMenu={(e) => {
        // Se o clique foi em uma categoria ou canal,
        // deixa o menu específico deles funcionar.
        if (
          e.target.closest(".category-header") ||
          e.target.closest(".channel")
        ) {
          return;
        }

        abrirMenuContexto(e, "servidor");
      }}
    >

      <div className="server-header">
        <h2>
          Descordi
        </h2>
      </div>

      {/* CATEGORIAS */}

      <div className="channel-section">

        {categorias.map((categoria) => {

          const canaisDaCategoria = canais.filter(
            (canal) => canal.category_id === categoria.id
          );

          return (
            <div className="category" key={categoria.id}>

              <div
                className="category-header"
                onContextMenu={(e) =>
                  abrirMenuContexto(e, "categoria", categoria)
                }
              >
                <strong>▼ {categoria.name}</strong>
              </div>

              {canaisDaCategoria.map(renderizarCanal)}

            </div>
          );
        })}

      </div>

      {/* MENU DE CONTEXTO */}

      {menuContexto && (
        <>
          <div
            className="context-overlay"
            onClick={fecharMenuContexto}
            onContextMenu={(e) => {
              e.preventDefault();
              fecharMenuContexto();
            }}
          />

          <div
            className="sidebar-context-menu"
            style={{
              top: menuContexto.y,
              left: menuContexto.x
            }}
            onClick={(e) => e.stopPropagation()}
          >

            {menuContexto.tipo === "servidor" && (
              <button onClick={() => {
                fecharMenuContexto();
                criarCategoria();
              }}>
                Criar categoria
              </button>
            )}

            {menuContexto.tipo === "categoria" && (
              <>
                <button onClick={() => {
                  fecharMenuContexto();
                  criarCanal(menuContexto.item.id, "text");
                }}>
                  Criar canal de texto
                </button>

                <button onClick={() => {
                  fecharMenuContexto();
                  criarCanal(menuContexto.item.id, "voice");
                }}>
                  Criar canal de voz
                </button>

                {menuContexto.item.created_by === userId && (
                  <>
                    <button onClick={() => {
                      fecharMenuContexto();
                      editarCategoria(menuContexto.item);
                    }}>
                      Editar categoria
                    </button>

                    <button
                      className="context-danger"
                      onClick={() => {
                        fecharMenuContexto();
                        excluirCategoria(menuContexto.item);
                      }}
                    >
                      Excluir categoria
                    </button>
                  </>
                )}
              </>
            )}

            {menuContexto.tipo === "canal" && (
              <>
                {menuContexto.item.created_by === userId && (
                  <>
                    <button onClick={() => {
                      fecharMenuContexto();
                      editarCanal(menuContexto.item);
                    }}>
                      Editar canal
                    </button>

                    <button
                      className="context-danger"
                      onClick={() => {
                        fecharMenuContexto();
                        excluirCanal(menuContexto.item);
                      }}
                    >
                      Excluir canal
                    </button>
                  </>
                )}
              </>
            )}

          </div>
        </>
      )}

    </aside>
  );
}

export default Sidebar;
