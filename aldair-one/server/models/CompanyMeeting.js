import mongoose from "mongoose";

const meetingParticipantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    role: {
      type: String,
      enum: ["host", "co_host", "participant"],
      default: "participant"
    },

    invitationStatus: {
      type: String,
      enum: [
        "invited",
        "accepted",
        "declined"
      ],
      default: "invited"
    },

    attendanceStatus: {
      type: String,
      enum: [
        "not_joined",
        "joined",
        "left"
      ],
      default: "not_joined"
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    joinedAt: {
      type: Date,
      default: null
    },

    leftAt: {
      type: Date,
      default: null
    }
  },
  {
    _id: false
  }
);

const companyMeetingSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation",
      default: null
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000
    },

    agenda: {
      type: [String],
      default: []
    },

    scope: {
      type: String,
      enum: ["company", "location"],
      default: "company",
      required: true
    },

    meetingType: {
      type: String,
      enum: ["online"],
      default: "online"
    },

    provider: {
      type: String,
      enum: ["livekit"],
      default: "livekit"
    },

    roomName: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },

    participants: {
      type: [meetingParticipantSchema],
      default: []
    },

    scheduledAt: {
      type: Date,
      required: true
    },

    startedAt: {
      type: Date,
      default: null
    },

    endedAt: {
      type: Date,
      default: null
    },

    status: {
      type: String,
      enum: [
        "draft",
        "scheduled",
        "live",
        "ended",
        "cancelled"
      ],
      default: "scheduled",
      index: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    endedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    cancellationReason: {
      type: String,
      default: "",
      maxlength: 500
    },

    notes: {
      type: String,
      default: "",
      maxlength: 5000
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Reuniões por empresa e data.
companyMeetingSchema.index({
  companyId: 1,
  scheduledAt: -1
});

// Filtrar reuniões por estado.
companyMeetingSchema.index({
  companyId: 1,
  status: 1,
  scheduledAt: -1
});

// Consultar reuniões de uma filial.
companyMeetingSchema.index({
  companyId: 1,
  locationId: 1,
  scheduledAt: -1
});

// Encontrar reuniões de um colaborador.
companyMeetingSchema.index({
  companyId: 1,
  "participants.userId": 1,
  scheduledAt: -1
});

// Evitar duplicação de participantes na mesma reunião.
companyMeetingSchema.pre("validate", function () {
  const participantIds = this.participants.map(
    participant => participant.userId.toString()
  );

  if (new Set(participantIds).size !== participantIds.length) {
    this.invalidate(
      "participants",
      "Um participante não pode ser adicionado mais de uma vez."
    );
  }

  if (this.scope === "location" && !this.locationId) {
    this.invalidate(
      "locationId",
      "Uma reunião de filial precisa de uma filial associada."
    );
  }

  if (this.scope === "company" && this.locationId) {
    this.invalidate(
      "locationId",
      "Uma reunião geral da empresa não deve ter uma filial específica."
    );
  }
});

const CompanyMeeting = mongoose.model(
  "CompanyMeeting",
  companyMeetingSchema
);

export default CompanyMeeting;
