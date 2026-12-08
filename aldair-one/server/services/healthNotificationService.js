
import Notification from "../models/Notification.js";

/**
 * Criar uma notificação interna do Tele Saúde.
 *
 * recipient: utilizador que recebe a notificação.
 * actor: utilizador que realizou a ação.
 * type: tipo de acontecimento.
 * title: título da notificação.
 * message: conteúdo da notificação.
 * appointmentId: consulta relacionada.
 * paymentId: pagamento relacionado.
 * metadata: informação adicional opcional.
 */
export async function createHealthNotification({
  recipient,
  actor = null,
  type,
  title,
  message,
  appointmentId = null,
  paymentId = null,
  metadata = {}
}) {
  try {
    if (!recipient || !type || !title || !message) {
      console.error(
        "Notificação do Tele Saúde inválida: faltam dados obrigatórios."
      );

      return null;
    }

    const notification = await Notification.create({
      recipient,
      actor,
      type,
      title,
      message,
      relatedAppointment: appointmentId,
      relatedPayment: paymentId,
      metadata
    });

    return notification;

  } catch (error) {
    // Uma falha de notificação não deve impedir
    // a operação principal do Tele Saúde.
    console.error(
      "Erro ao criar notificação do Tele Saúde:",
      error.message
    );

    return null;
  }
}
