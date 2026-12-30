// Whole solutions as Claude gives them, by which it is judged how a board looks that BOB has drawn from one. Only data: the tests
// and the bench both read it. Claude gives no places, only what a piece stands near to.
import type { Edit } from "../api/types.ts";

const add = (id: string, part: string, kind: string, name: string, near: string | null, group: string | null = null): Edit => ({ do: "add", id, part, kind, name, group, near });
const join = (from: string, to: string, label = "", later = false): Edit => ({ do: "connect", from, to, label, later });

/** A group of the learner's that is there before the solution comes. Claude knows it by its `id`. */
export type Region = { id: string; label: string; x: number; y: number; width: number; height: number };
/** `after` is the solution that stands on the board when this one comes. Its pieces are then called "p" and their old number, as Claude is told of them. */
export type Solution = { edits: readonly Edit[]; groups?: readonly Region[]; after?: string };

export const SOLUTIONS: Readonly<Record<string, Solution>> = {
  /** Files that skip the services. Two arrows of it ran through pieces, and the words of a third lay on another one. */
  files: {
    edits: [
      add("n1", "Web client", "client", "Web app", null),
      add("n2", "API Gateway", "gateway", "API gateway", "n1"),
      add("n3", "Service", "service", "Metadata service", "n2"),
      add("n4", "PostgreSQL", "sql", "Metadata", "n3"),
      add("n5", "Redis", "cache", "Hot metadata", "n3"),
      add("n6", "Amazon S3", "blob", "File store", "n2"),
      add("n7", "Apache Kafka", "queue", "Upload events", "n6"),
      add("n8", "Worker", "worker", "Thumbnail worker", "n7"),
      add("n9", "CDN", "cdn", "CDN", "n1"),
      join("n1", "n2", "asks for a link"),
      join("n2", "n3", "metadata"),
      join("n3", "n4", "writes"),
      join("n3", "n5", "reads"),
      join("n1", "n6", "sends the file"),
      join("n6", "n7", "file is there", true),
      join("n7", "n8", "", true),
      join("n8", "n6", "thumbnail"),
      join("n1", "n9", "gets files"),
      join("n9", "n6", "on a miss"),
    ],
  },
  /** Folders that are the same on every device. Everything hangs on the service, and the way back to the client is long. */
  sync: {
    edits: [
      add("n1", "Mobile app", "client", "Device", null),
      add("n2", "API Gateway", "api-gateway", "API gateway", "n1"),
      add("n3", "Service", "service", "Folder service", "n2"),
      add("n4", "MySQL", "sql", "Folders", "n3"),
      add("n5", "Amazon S3", "object-storage", "File blocks", "n1"),
      add("n6", "Kafka", "event-log", "Changes", "n3"),
      add("n7", "WebSocket servers", "realtime-gateway", "Notifier", "n6"),
      add("n8", "Redis", "cache", "Recent folders", "n3"),
      add("n9", "Workers", "worker", "Cleaner", "n6"),
      join("n1", "n2", "list, commit"),
      join("n2", "n3", "checked calls"),
      join("n1", "n5", "blocks by signed link"),
      join("n3", "n4", "saves versions"),
      join("n3", "n8", "looks up"),
      join("n3", "n6", "folder changed", true),
      join("n6", "n7", "who to tell", true),
      join("n7", "n1", "something is new", true),
      join("n6", "n9", "old versions", true),
      join("n9", "n5", "deletes blocks", true),
      join("n9", "n4", "forgets versions", true),
    ],
  },
  feed: {
    edits: [
      add("n1", "Mobile app", "client", "App", null),
      add("n2", "Load balancer", "load-balancer", "Load balancer", "n1"),
      add("n3", "Service", "service", "Post service", "n2"),
      add("n4", "Service", "service", "Feed service", "n2"),
      add("n5", "Cassandra", "wide-column", "Posts", "n3"),
      add("n6", "Kafka", "event-log", "New posts", "n3"),
      add("n7", "Worker", "worker", "Fan-out worker", "n6"),
      add("n8", "Neo4j", "graph", "Followers", "n7"),
      add("n9", "Redis", "cache", "Ready feeds", "n4"),
      add("n10", "CDN", "cdn", "Pictures", "n1"),
      join("n1", "n2", "post, read feed"),
      join("n2", "n3", "new post"),
      join("n2", "n4", "read feed"),
      join("n3", "n5", "saves"),
      join("n3", "n6", "post created", true),
      join("n6", "n7", "", true),
      join("n7", "n8", "who follows"),
      join("n7", "n9", "adds the post", true),
      join("n4", "n9", "reads ids"),
      join("n4", "n5", "reads posts"),
      join("n1", "n10", "loads pictures"),
    ],
  },
  /** In two groups that the learner has drawn. */
  tickets: {
    groups: [
      { id: "g1", label: "Selling", x: 260, y: 0, width: 700, height: 520 },
      { id: "g2", label: "Data", x: 1060, y: 0, width: 420, height: 520 },
    ],
    edits: [
      add("n1", "Web client", "client", "Buyer", null),
      add("n2", "Load balancer", "load-balancer", "Entrance", "n1", "g1"),
      add("n3", "Service", "service", "Booking service", "n2", "g1"),
      add("n4", "Service", "service", "Event service", "n2", "g1"),
      add("n5", "PostgreSQL", "sql", "Orders", "n3", "g2"),
      add("n6", "Redis", "cache", "Held seats", "n3", "g2"),
      add("n7", "Stripe", "payment", "Payment provider", "n3"),
      add("n8", "RabbitMQ", "queue", "Paid orders", "n3", "g1"),
      add("n9", "Worker", "worker", "Ticket mailer", "n8", "g1"),
      join("n1", "n2", "look, book"),
      join("n2", "n3", "book a seat"),
      join("n2", "n4", "show events"),
      join("n4", "n5", "reads events"),
      join("n3", "n6", "holds a seat"),
      join("n3", "n5", "saves the order"),
      join("n3", "n7", "charges the card"),
      join("n3", "n8", "order is paid", true),
      join("n8", "n9", "", true),
      join("n9", "n5", "reads the order"),
    ],
  },
  chat: {
    edits: [
      add("n1", "Mobile app", "client", "Sender", null),
      add("n2", "WebSocket servers", "realtime-gateway", "Connection server", "n1"),
      add("n3", "Service", "service", "Chat service", "n2"),
      add("n4", "Cassandra", "wide-column", "Messages", "n3"),
      add("n5", "Redis", "cache", "Who is online", "n2"),
      add("n6", "Kafka", "event-log", "Message log", "n3"),
      add("n7", "Worker", "worker", "Delivery worker", "n6"),
      add("n8", "Push service", "push", "Push service", "n7"),
      add("n9", "Mobile app", "client", "Receiver", "n8"),
      add("n10", "Service", "service", "Group service", "n3"),
      add("n11", "PostgreSQL", "sql", "Groups", "n10"),
      add("n12", "Amazon S3", "blob", "Photos", "n1"),
      join("n1", "n2", "sends"),
      join("n2", "n3", "message"),
      join("n2", "n5", "online, offline"),
      join("n3", "n4", "saves"),
      join("n3", "n6", "message saved", true),
      join("n3", "n10", "who is in it"),
      join("n10", "n11", "reads"),
      join("n6", "n7", "", true),
      join("n7", "n5", "which server"),
      join("n7", "n2", "deliver", true),
      join("n7", "n8", "is offline", true),
      join("n8", "n9", "wakes the phone", true),
      join("n1", "n12", "uploads"),
    ],
  },
  /** A later stage: what stands already must stay where it is. */
  later: {
    after: "files",
    edits: [
      add("n1", "Rate limiter", "rate-limiter", "Rate limiter", "p2"),
      add("n2", "PostgreSQL", "sql", "Metadata copy", "p4"),
      add("n3", "Worker", "worker", "Virus scanner", "p7"),
      join("p2", "n1", "is it allowed"),
      join("p4", "n2", "copies at once"),
      join("p7", "n3", "", true),
      join("n3", "p6", "locks bad files"),
      join("n3", "p4", "marks it", true),
    ],
  },
};
