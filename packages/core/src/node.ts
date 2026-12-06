/**
 * Framework node primitives — the base abstraction for every node
 * in the Semantic Application Graph.
 */

import { type NodeId, generateNodeId } from './identity.js';

export type SemanticNodeType =
  | 'application'
  | 'page'
  | 'section'
  | 'container'
  | 'heading'
  | 'text'
  | 'button'
  | 'input'
  | 'textarea'
  | 'select'
  | 'option'
  | 'checkbox'
  | 'radio'
  | 'label'
  | 'form'
  | 'list'
  | 'list-item'
  | 'image'
  | 'link'
  | 'code'
  | 'component'
  | 'slot'
  | 'fragment'
  | 'reactive-list'
  | 'conditional'
  | 'portal'
  | 'head';

export interface NodeMetadata {
  readonly createdAt: number;
  readonly [key: string]: unknown;
}

export abstract class BaseNode {
  readonly id: NodeId;
  readonly type: SemanticNodeType;
  readonly metadata: NodeMetadata;

  constructor(type: SemanticNodeType, id?: NodeId) {
    this.type = type;
    this.id = id ?? generateNodeId(type);
    this.metadata = { createdAt: Date.now() };
  }

  abstract clone(): BaseNode;
}
