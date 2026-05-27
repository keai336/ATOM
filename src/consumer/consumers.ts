import type { IndexStore } from "../index/index-store";
import { WalletConsumer } from "./wallet-consumer";
import { PersonConsumer } from "./person-consumer";
import { ProjectConsumer } from "./project-consumer";
import { TaskConsumer } from "./task-consumer";
import { ObjectConsumer } from "./object-consumer";
import { FinanceConsumer } from "./finance-consumer";
import { LivingCostConsumer } from "./living-cost-consumer";
import { ActivityConsumer } from "./activity-consumer";
import { ProjectionQueryService } from "./query-services";
import type { ProjectionPayloadFieldResolver } from "../projection/projection-payload";

export { WalletConsumer } from "./wallet-consumer";
export { PersonConsumer } from "./person-consumer";
export { ProjectConsumer } from "./project-consumer";
export { TaskConsumer } from "./task-consumer";
export { ObjectConsumer } from "./object-consumer";
export { FinanceConsumer } from "./finance-consumer";
export { LivingCostConsumer } from "./living-cost-consumer";
export { ActivityConsumer } from "./activity-consumer";
export type { ObjectSelector, ObjectSelectorInput } from "./consumer-utils";
export { ProjectionQueryService } from "./query-services";

export class LifeOSConsumers {
  readonly wallet: WalletConsumer;
  readonly person: PersonConsumer;
  readonly project: ProjectConsumer;
  readonly task: TaskConsumer;
  readonly object: ObjectConsumer;
  readonly finance: FinanceConsumer;
  readonly livingCost: LivingCostConsumer;
  readonly activity: ActivityConsumer;
  readonly projection: ProjectionQueryService;

  constructor(store: IndexStore, projectionFields: ProjectionPayloadFieldResolver = () => []) {
    this.wallet = new WalletConsumer(store);
    this.person = new PersonConsumer(store);
    this.project = new ProjectConsumer(store);
    this.task = new TaskConsumer(store);
    this.object = new ObjectConsumer(store);
    this.finance = new FinanceConsumer(store);
    this.livingCost = new LivingCostConsumer(store);
    this.activity = new ActivityConsumer(store);
    this.projection = new ProjectionQueryService(store, projectionFields);
  }
}
