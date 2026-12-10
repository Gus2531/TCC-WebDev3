
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supaBaseClient";

function VoiceChannel({ channelId, nomeCanal }) {
  const navigate = useNavigate();

  const [participantes, setParticipantes] = useState([]);
  const [microfoneAtivo, setMicrofoneAtivo] = useState(true);
  const [audioAtivo, setAudioAtivo] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const usuarioRef = useRef(null);
  const streamRef = useRef(null);
  const canalRef = useRef(null);
  const conexoesRef = useRef(new Map());
  const ofertasEnviadasRef = useRef(new Set());
  const candidatosPendentesRef = useRef(new Map());
  const audiosRef = useRef(new Map());
  const sessaoRef = useRef(crypto.randomUUID());

  const [streamsRemotos, setStreamsRemotos] = useState({});

  useEffect(() => {
    let ativo = true;

    async function iniciarSala() {
      try {
        // Identificar usuário
        const { data: { user }, error: erroUsuario } =
          await supabase.auth.getUser();

        if (erroUsuario || !user) {
          throw new Error("Não foi possível identificar o usuário.");
        }

        const { data: perfil } = await supabase
          .from("profiles")
          .select("username")
          .eq("id", user.id)
          .maybeSingle();

        const usuario = {
          id: user.id,
          sessao: sessaoRef.current,
          nome:
            perfil?.username ||
            user.user_metadata?.username ||
            "Usuário"
        };

        usuarioRef.current = usuario;

        // Solicitar acesso ao microfone
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false
        });

        if (!ativo) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;

        // Criar canal de comunicação no Supabase
        const canal = supabase.channel(`voice-${channelId}`, {
          config: {
            presence: {
              key: usuario.sessao
            }
          }
        });

        canalRef.current = canal;

        function enviarSinal(destinatario, sinal) {
          canal.send({
            type: "broadcast",
            event: "signal",
            payload: {
              from: usuario.sessao,
              to: destinatario,
              nome: usuario.nome,
              signal: sinal
            }
          });
        }

        // Criar conexão WebRTC com outro participante
        function criarConexao(participante) {
          const id = participante.sessao;

          if (conexoesRef.current.has(id)) {
            return conexoesRef.current.get(id);
          }

          const conexao = new RTCPeerConnection();

          stream.getTracks().forEach(track => {
            conexao.addTrack(track, stream);
          });

          conexao.onicecandidate = (event) => {
            if (event.candidate) {
              enviarSinal(id, {
                tipo: "ice",
                candidato: event.candidate
              });
            }
          };

          conexao.ontrack = (event) => {
            const streamRecebido = event.streams[0];

            if (streamRecebido) {
              setStreamsRemotos(prev => ({
                ...prev,
                [id]: streamRecebido
              }));
            }
          };

          conexao.onconnectionstatechange = () => {
            if (
              conexao.connectionState === "failed" ||
              conexao.connectionState === "closed"
            ) {
              conexao.close();
              conexoesRef.current.delete(id);
              ofertasEnviadasRef.current.delete(id);

              setStreamsRemotos(prev => {
                const novos = { ...prev };
                delete novos[id];
                return novos;
              });
            }
          };

          conexoesRef.current.set(id, conexao);

          return conexao;
        }

        async function processarCandidatos(id, conexao) {
          const candidatos =
            candidatosPendentesRef.current.get(id) || [];

          for (const candidato of candidatos) {
            await conexao.addIceCandidate(
              new RTCIceCandidate(candidato)
            );
          }

          candidatosPendentesRef.current.delete(id);
        }

        // Receber sinais de outros participantes
        canal.on(
          "broadcast",
          { event: "signal" },
          async ({ payload }) => {
            if (!ativo || payload.to !== usuario.sessao) return;

            const participante = {
              sessao: payload.from,
              nome: payload.nome || "Usuário"
            };

            const conexao = criarConexao(participante);
            const sinal = payload.signal;

            try {
              if (sinal.tipo === "offer") {
                await conexao.setRemoteDescription(
                  new RTCSessionDescription(sinal.descricao)
                );

                await processarCandidatos(
                  participante.sessao,
                  conexao
                );

                const resposta = await conexao.createAnswer();

                await conexao.setLocalDescription(resposta);

                enviarSinal(participante.sessao, {
                  tipo: "answer",
                  descricao: conexao.localDescription
                });
              }

              if (sinal.tipo === "answer") {
                await conexao.setRemoteDescription(
                  new RTCSessionDescription(sinal.descricao)
                );

                await processarCandidatos(
                  participante.sessao,
                  conexao
                );
              }

              if (sinal.tipo === "ice") {
                if (conexao.remoteDescription) {
                  await conexao.addIceCandidate(
                    new RTCIceCandidate(sinal.candidato)
                  );
                } else {
                  const pendentes =
                    candidatosPendentesRef.current.get(
                      participante.sessao
                    ) || [];

                  pendentes.push(sinal.candidato);

                  candidatosPendentesRef.current.set(
                    participante.sessao,
                    pendentes
                  );
                }
              }
            } catch (error) {
              console.error("Erro na conexão de voz:", error);
            }
          }
        );

        // Atualizar lista de participantes
        canal.on("presence", { event: "sync" }, async () => {
          if (!ativo) return;

          const estado = canal.presenceState();

          const lista = Object.values(estado)
            .flat()
            .filter(p => p.sessao !== usuario.sessao);

          setParticipantes(lista);

          // Criar conexões com os outros participantes
          for (const participante of lista) {
            const conexao = criarConexao(participante);

            // Apenas um dos dois usuários cria a oferta
            if (
              usuario.sessao.localeCompare(participante.sessao) < 0 &&
              !ofertasEnviadasRef.current.has(participante.sessao)
            ) {
              ofertasEnviadasRef.current.add(participante.sessao);

              try {
                const oferta = await conexao.createOffer();

                await conexao.setLocalDescription(oferta);

                enviarSinal(participante.sessao, {
                  tipo: "offer",
                  descricao: conexao.localDescription
                });
              } catch (error) {
                console.error("Erro ao iniciar chamada:", error);
                ofertasEnviadasRef.current.delete(
                  participante.sessao
                );
              }
            }
          }
        });

        // Entrar na sala
        canal.subscribe(async (status) => {
          if (status === "SUBSCRIBED" && ativo) {
            await canal.track({
              sessao: usuario.sessao,
              user_id: usuario.id,
              nome: usuario.nome
            });

            setCarregando(false);
          }

          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setErro("Não foi possível conectar à sala de voz.");
            setCarregando(false);
          }
        });

      } catch (error) {
        console.error(error);

        if (ativo) {
          setErro(
            error.name === "NotAllowedError"
              ? "Permita o acesso ao microfone para entrar na ligação."
              : error.message || "Não foi possível iniciar a ligação."
          );

          setCarregando(false);
        }
      }
    }

    iniciarSala();

    return () => {
      ativo = false;

      // Encerrar todas as conexões
      conexoesRef.current.forEach(conexao => {
        conexao.close();
      });

      conexoesRef.current.clear();
      ofertasEnviadasRef.current.clear();
      candidatosPendentesRef.current.clear();

      // Desligar microfone
      streamRef.current?.getTracks().forEach(track => {
        track.stop();
      });

      // Sair da sala
      if (canalRef.current) {
        supabase.removeChannel(canalRef.current);
        canalRef.current = null;
      }

      setStreamsRemotos({});
    };
  }, [channelId]);

  function alternarMicrofone() {
    const novoEstado = !microfoneAtivo;

    streamRef.current?.getAudioTracks().forEach(track => {
      track.enabled = novoEstado;
    });

    setMicrofoneAtivo(novoEstado);
  }

  function sairDaSala() {
    navigate("/");
  }

  if (carregando) {
    return (
      <div className="voice-loading">
        <p>Conectando à sala de voz...</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="voice-loading">
        <p>{erro}</p>
        <button onClick={() => navigate("/")}>
          Voltar
        </button>
      </div>
    );
  }

  return (
    <div className="voice-room">
      <header className="voice-header">
        <div>
          <h2>🔊 {nomeCanal}</h2>
          <p>
            {participantes.length + 1} participante(s) na ligação
          </p>
        </div>
      </header>

      <div className="voice-participants">
        <div className="voice-participant">
          <div className="voice-avatar">
            {usuarioRef.current?.nome?.charAt(0).toUpperCase()}
          </div>

          <strong>{usuarioRef.current?.nome} (Você)</strong>

          <span>
            {microfoneAtivo ? "Microfone ligado" : "Microfone desligado"}
          </span>
        </div>

        {participantes.map(participante => (
          <div
            className="voice-participant"
            key={participante.sessao}
          >
            <div className="voice-avatar">
              {participante.nome?.charAt(0).toUpperCase()}
            </div>

            <strong>{participante.nome}</strong>

            <span>Conectado</span>
          </div>
        ))}

        {participantes.length === 0 && (
          <p className="voice-empty">
            Você está sozinho neste canal. Quando alguém entrar,
            a ligação será iniciada.
          </p>
        )}
      </div>

      {/* Áudios recebidos dos outros participantes */}
      <div className="voice-audios">
        {Object.entries(streamsRemotos).map(([id, stream]) => (
          <audio
            key={id}
            autoPlay
            playsInline
            muted={!audioAtivo}
            ref={elemento => {
              if (elemento && elemento.srcObject !== stream) {
                elemento.srcObject = stream;
                elemento.play().catch(error => {
                  console.warn("Não foi possível reproduzir o áudio:", error);
                });
              }

              audiosRef.current.set(id, elemento);
            }}
          />
        ))}
      </div>

      <footer className="voice-controls">
        <button
          className={microfoneAtivo ? "" : "voice-disabled"}
          onClick={alternarMicrofone}
        >
          {microfoneAtivo ? "🎤 Microfone" : "🔇 Microfone"}
        </button>

        <button
          className={audioAtivo ? "" : "voice-disabled"}
          onClick={() => setAudioAtivo(!audioAtivo)}
        >
          {audioAtivo ? "🔊 Áudio" : "🔇 Áudio"}
        </button>

        <button
          className="voice-leave"
          onClick={sairDaSala}
        >
          📞 Sair da chamada
        </button>
      </footer>
    </div>
  );
}

export default VoiceChannel;
