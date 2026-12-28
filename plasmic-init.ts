import { initPlasmicLoader } from "@plasmicapp/loader-nextjs";
import dynamic from "next/dynamic";
import * as React from "react";

import { Spinner } from "./components/ui/spinner";

// UI components com refActions: o next/dynamic não repassa ref pro
// componente interno, e os botões do Plasmic chamam essas ações
// (colar/copiar/limpar/cronômetro) pela ref. O wrapper abaixo usa
// React.lazy + forwardRef: o chunk só baixa na página que usa a
// ferramenta (antes bloco+arrumador+encaminhador+preceptoria+supabase
// iam no bundle inicial de toda página do catchall, inclusive a home),
// e a ref chega ao componente real assim que ele monta. Clique num
// botão de ação antes disso é no-op (ref ainda vazia), igual a clicar
// durante o spinner.
function comRefPreguicoso<P extends object, R>(
  loader: () => Promise<{ default: React.ComponentType<P & React.RefAttributes<R>> }>
) {
  const Lazy = React.lazy(loader);
  const Wrapper = React.forwardRef<R, P>(function ComponentePreguicoso(props, ref) {
    return React.createElement(
      React.Suspense,
      { fallback: React.createElement(Spinner) },
      React.createElement(Lazy, { ...props, ref })
    );
  });
  return Wrapper;
}

const FormularioInput = comRefPreguicoso(() => import("./components/ui/arrumador_ui_entrada"));
const FormularioOutput = comRefPreguicoso(() => import("./components/ui/arrumador_ui_saida"));
const Bloco = comRefPreguicoso(() => import("./components/ui/bloco_ui"));
const Preceptoria = comRefPreguicoso(() => import("./components/ui/preceptoria_ui"));
const EncaminhaEspecialidade = comRefPreguicoso(() => import("./components/ui/encaminhador_ui_entrada_especialidade"));
const EncaminhaInput = comRefPreguicoso(() => import("./components/ui/encaminhador_ui_entrada_prontuario"));
const EncaminhaOutput = comRefPreguicoso(() => import("./components/ui/encaminhador_ui_saida"));

// Ferramentas pesadas sem refActions: chunk próprio, baixado só na página
// que usa (antes todas iam no bundle inicial de qualquer página do
// catchall — 605 kB de First Load JS até na home). ssr: false porque com
// SSR o Next pré-carrega todos os chunks dinâmicos alcançáveis da página,
// anulando a divisão; a ferramenta é formulário interativo, então ela
// monta no cliente com o placeholder abaixo enquanto o chunk baixa.
const carregandoFerramenta = () => React.createElement(Spinner);
const GeriatriaUI = dynamic(() => import("./components/ui/geriatria_ui"), { loading: carregandoFerramenta, ssr: false });
const CalculadoraPREVENT = dynamic(() => import("./components/ui/escores_ui"), { loading: carregandoFerramenta, ssr: false });
const CalculadoraGestacional = dynamic(() => import("./components/ui/prenatal_ui"), { loading: carregandoFerramenta, ssr: false });
const RastreiosPreventivos = dynamic(() => import("./components/ui/rastreios_ui"), { loading: carregandoFerramenta, ssr: false });
const CalculadoraVisita = dynamic(() => import("./components/ui/visita_ui"), { loading: carregandoFerramenta, ssr: false });
const PuericulturaUI = dynamic(() => import("./components/ui/puericultura_ui"), { loading: carregandoFerramenta, ssr: false });
const ExamesUI = dynamic(() => import("./components/ui/exames_ui"), { loading: carregandoFerramenta, ssr: false });
const PsiquiatriaUI = dynamic(() => import("./components/ui/psiquiatria_ui"), { loading: carregandoFerramenta, ssr: false });
const EcgUI = dynamic(() => import("./components/ui/ecg_ui"), { loading: carregandoFerramenta, ssr: false });
const EncaminhaUI = dynamic(() => import("./components/ui/encaminha_ui"), { loading: carregandoFerramenta, ssr: false });
const CalendarUI = dynamic(() => import("./components/ui/calendar_ui"), { loading: carregandoFerramenta, ssr: false });
const ImplanonUI = dynamic(() => import("./components/ui/implanon_ui"), { loading: carregandoFerramenta, ssr: false });

// Action HOCs (code overrides)
import {
  comBotaoDisparar,
  comBotaoCopiar as comBotaoCopiarArrumador,
  comBotaoLimpar,
  comBotaoColar as comBotaoColarArrumador,
} from "./components/actions/arrumador_acoes";
import {
  comBotaoGerar,
  comBotaoColarEncaminha,
  comBotaoCopiarEncaminha,
  comBotaoLimparEncaminha,
} from "./components/actions/encaminhador_acoes";

export const PLASMIC = initPlasmicLoader({
  projects: [
    {
      id: "34iiJXfbpwhozM9QTesRHm",
      token: "dlci6cKZQgQmkLVdTVNfZcfxjyltgMHbSdZQDwhXOJGfBHAMldFq6cZi4deePl8tl2PF8fYxJxDlRTOhSW0g",
    },
  ],
  preview: false,
});

// ---------------------------------------------------------------------------
// UI Components
// ---------------------------------------------------------------------------

PLASMIC.registerComponent(FormularioInput, {
  name: "FormularioInput",
  props: {},
  refActions: {
    colarNoInput: {
      description: "Paste content from clipboard to input",
      argTypes: [],
    },
    executarPrompt: {
      description: "Execute the arrumador prompt",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(FormularioOutput, {
  name: "FormularioOutput",
  props: {},
  refActions: {
    executarPrompt: {
      description: "Execute the arrumador prompt",
      argTypes: [],
    },
    copiarOutput: {
      description: "Copy output to clipboard",
      argTypes: [],
    },
    colarNoInput: {
      description: "Paste content from clipboard to input",
      argTypes: [],
    },
    limparTudo: {
      description: "Clear input and output",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(Bloco, {
  name: "Bloco",
  props: {},
  refActions: {
    copiar: {
      description: "Copy editor content to clipboard",
      argTypes: [],
    },
    colar: {
      description: "Paste content from clipboard to editor",
      argTypes: [],
    },
    substituir: {
      description: "Replace editor content with specified text",
      argTypes: [{ name: "texto", type: "string" }],
    },
    limpar: {
      description: "Clear editor content",
      argTypes: [],
    },
    cronometro: {
      description: "Activate timer",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(Preceptoria, {
  name: "Preceptoria",
  props: {},
  refActions: {
    cronometro: {
      description: "Activate timer",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(EncaminhaEspecialidade, {
  name: "EncaminhaEspecialidade",
  props: {},
  refActions: {
    executarEncaminhamento: {
      description: "Execute the encaminhamento",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(EncaminhaInput, {
  name: "EncaminhaInput",
  props: {},
  refActions: {
    colarNoInput: {
      description: "Paste content from clipboard to input",
      argTypes: [],
    },
    executarEncaminhamento: {
      description: "Execute the encaminhamento",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(EncaminhaOutput, {
  name: "EncaminhaOutput",
  props: {},
  refActions: {
    executarEncaminhamento: {
      description: "Execute the encaminhamento",
      argTypes: [],
    },
    copiarOutput: {
      description: "Copy output to clipboard",
      argTypes: [],
    },
    limparTudo: {
      description: "Clear input and output",
      argTypes: [],
    },
  },
});

PLASMIC.registerComponent(GeriatriaUI, {
  name: "GeriatriaUI",
  props: {},
});

PLASMIC.registerComponent(CalculadoraPREVENT, {
  name: "CalculadoraPREVENT",
  props: {},
});

PLASMIC.registerComponent(CalculadoraGestacional, {
  name: "CalculadoraGestacional",
  props: {},
});

PLASMIC.registerComponent(RastreiosPreventivos, {
  name: "RastreiosPreventivos",
  props: {},
});

PLASMIC.registerComponent(CalculadoraVisita, {
  name: "CalculadoraVisita",
  props: {},
});

PLASMIC.registerComponent(PuericulturaUI, {
  name: "PuericulturaUI",
  props: {},
});

PLASMIC.registerComponent(ExamesUI, {
  name: "ExamesUI",
  props: {},
});

PLASMIC.registerComponent(PsiquiatriaUI, {
  name: "PsiquiatriaUI",
  props: {},
});

PLASMIC.registerComponent(EcgUI, {
  name: "EcgUI",
  props: {},
});

PLASMIC.registerComponent(EncaminhaUI, {
  name: "EncaminhaUI",
  props: {},
});

PLASMIC.registerComponent(CalendarUI, {
  name: "CalendarUI",
  props: {},
});

PLASMIC.registerComponent(ImplanonUI, {
  name: "ImplanonUI",
  props: {},
});

const OrientacoesUI = dynamic(() => import("./components/ui/orientacoes_ui"), { loading: carregandoFerramenta, ssr: false });
PLASMIC.registerComponent(OrientacoesUI, {
  name: "OrientacoesUI",
  props: {},
});

const ImpressosUI = dynamic(() => import("./components/ui/impressos_ui"), { loading: carregandoFerramenta, ssr: false });
PLASMIC.registerComponent(ImpressosUI, {
  name: "ImpressosUI",
  props: {},
});








// ---------------------------------------------------------------------------
// Action HOCs (code overrides)
// ---------------------------------------------------------------------------

// Agenda
export {
};

// Arrumador
export {
  comBotaoDisparar,
  comBotaoCopiarArrumador,
  comBotaoLimpar,
  comBotaoColarArrumador,
};

// Encaminhador
export {
  comBotaoGerar,
  comBotaoColarEncaminha,
  comBotaoCopiarEncaminha,
  comBotaoLimparEncaminha,
};
