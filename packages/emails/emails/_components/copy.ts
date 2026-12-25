import type { EmailLanguage } from "./language";

/** Texts of the emails a status page sends to its subscribers. */
export const subscriberCopy = {
  en: {
    support: "Support",
    brand: (page: string) => `${page} Status`,
    subscription: {
      subject: (page: string) => `Confirm your subscription to ${page}`,
      preview: (term: string) =>
        `Just confirm on the page. The link is valid for ${term}.`,
      pill: "Confirm",
      reason: (page: string) =>
        `You get this because this address was subscribed to updates from ${page}. If that wasn’t you, ignore this email.`,
      title: (page: string) => `Confirm your subscription to ${page}`,
      body: (term: string) =>
        `Once confirmed, you get email updates from this status page. The link is valid for ${term}.`,
      bodyForServices: (services: string, term: string) =>
        `Once confirmed, you get email updates about: ${services}. The link is valid for ${term}.`,
      action: "Confirm subscription",
    },
    update: {
      resolvedSubject: (title: string) => `RESOLVED: ${title}`,
      status: {
        investigating: "investigating",
        identified: "identified",
        monitoring: "monitoring",
        resolved: "resolved",
        maintenance: "maintenance",
      },
      impact: {
        operational: "Operational",
        degraded_performance: "Degraded performance",
        partial_outage: "Partial outage",
        major_outage: "Major outage",
      },
      componentLabel: {
        investigating: "Affected",
        identified: "Affected",
        monitoring: "Monitoring",
        resolved: "Resolved",
        maintenance: "Maintenance",
      },
      resolvedPreview: (components: string) => `Resolved for ${components}.`,
      maintenancePreview: (components: string) =>
        `Planned work on ${components}.`,
      update: (index: number) => `Update ${index}`,
      elapsed: (duration: string) => `${duration} in`,
      unsubscribe: "Unsubscribe",
      manage: "Manage notifications",
      reason: (page: string) =>
        `You get this because you subscribed to updates from ${page}.`,
      action: "Follow on the status page",
    },
  },
  "pt-BR": {
    support: "Suporte",
    brand: (page: string) => `Status ${page}`,
    subscription: {
      subject: (page: string) => `Confirme sua inscrição em ${page}`,
      preview: (term: string) =>
        `Falta só confirmar na página. O link vale por ${term}.`,
      pill: "Confirmar",
      reason: (page: string) =>
        `Você recebe este e-mail porque este endereço foi inscrito nas atualizações de ${page}. Se não foi você, ignore esta mensagem.`,
      title: (page: string) => `Confirme sua inscrição em ${page}`,
      body: (term: string) =>
        `Depois de confirmar, você recebe por e-mail as atualizações desta página de status. O link vale por ${term}.`,
      bodyForServices: (services: string, term: string) =>
        `Depois de confirmar, você recebe por e-mail as atualizações de: ${services}. O link vale por ${term}.`,
      action: "Confirmar inscrição",
    },
    update: {
      resolvedSubject: (title: string) => `RESOLVIDO: ${title}`,
      status: {
        investigating: "investigando",
        identified: "identificado",
        monitoring: "monitorando",
        resolved: "resolvido",
        maintenance: "manutenção",
      },
      impact: {
        operational: "Em operação",
        degraded_performance: "Desempenho degradado",
        partial_outage: "Interrupção parcial",
        major_outage: "Interrupção grave",
      },
      componentLabel: {
        investigating: "Impacto em",
        identified: "Impacto em",
        monitoring: "Monitorando",
        resolved: "Resolvido",
        maintenance: "Manutenção",
      },
      resolvedPreview: (components: string) => `Resolvido: ${components}.`,
      maintenancePreview: (components: string) =>
        `Manutenção programada: ${components}.`,
      update: (index: number) => `Atualização ${index}`,
      elapsed: (duration: string) => `${duration} desde o início`,
      unsubscribe: "Cancelar inscrição",
      manage: "Gerenciar avisos",
      reason: (page: string) =>
        `Você recebe este e-mail porque se inscreveu nas atualizações de ${page}.`,
      action: "Acompanhar na página de status",
    },
  },
} satisfies Record<EmailLanguage, unknown>;

/** Subject of the "confirm your subscription" email. */
export function pageSubscriptionSubject(page: string, language: EmailLanguage) {
  return subscriberCopy[language].subscription.subject(page);
}
