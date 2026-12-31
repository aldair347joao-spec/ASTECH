
import mongoose from "mongoose";

const lessonSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },
    contentType: {
      type: String,
      enum: ["video", "text", "document", "link"],
      default: "text"
    },
    contentUrl: {
      type: String,
      trim: true,
      default: ""
    },
    durationMinutes: {
      type: Number,
      min: 0,
      default: 0
    },
    order: {
      type: Number,
      default: 1
    },
    isPublished: {
      type: Boolean,
      default: false
    }
  },
  { _id: true }
);

const moduleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },
    order: {
      type: Number,
      default: 1
    },
    lessons: {
      type: [lessonSchema],
      default: []
    }
  },
  { _id: true }
);

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },

    // null = cursos próprios da ALDAIR ONE.
    // ObjectId = curso pertencente a um centro.
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingCenter",
      default: null,
      index: true
    },

    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    description: {
      type: String,
      trim: true,
      default: ""
    },

    category: {
      type: String,
      required: true,
      trim: true
    },

    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner"
    },

    // Endereço público da imagem, quando aplicável.
    coverImage: {
      type: String,
      trim: true,
      default: ""
    },

    // Identificador do ficheiro guardado no MongoDB GridFS.
    coverImageStorageKey: {
      type: String,
      trim: true,
      default: ""
    },

    // MIME type da imagem de capa.
    coverImageMimeType: {
      type: String,
      trim: true,
      default: ""
    },

    price: {
      amount: {
        type: Number,
        min: 0,
        default: 0
      },
      currency: {
        type: String,
        default: "AOA"
      }
    },

    durationHours: {
      type: Number,
      min: 0,
      default: 0
    },

    modules: {
      type: [moduleSchema],
      default: []
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft"
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// O mesmo slug pode existir em centros diferentes,
// mas não pode repetir-se dentro do mesmo centro.
courseSchema.index(
  { centerId: 1, slug: 1 },
  {
    unique: true,
    name: "unique_course_slug_per_center"
  }
);

courseSchema.index({
  centerId: 1,
  status: 1,
  createdAt: -1
});

courseSchema.index({
  centerId: 1,
  category: 1
});

const Course =
  mongoose.models.Course ||
  mongoose.model("Course", courseSchema);

export default Course;
