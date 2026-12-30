// Built by tools/build.mjs from src/server/; do not edit.
import {createRequire as __cr} from "node:module";
const require = __cr(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS({
  "node_modules/yaml/dist/nodes/identity.js"(exports) {
    "use strict";
    var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
    var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
    var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
    var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
    var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
    var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
    var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
    var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
    var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
    var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
    var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
    var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
    var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
    function isCollection(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case MAP:
          case SEQ:
            return true;
        }
      return false;
    }
    function isNode(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case ALIAS:
          case MAP:
          case SCALAR:
          case SEQ:
            return true;
        }
      return false;
    }
    var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;
    exports.ALIAS = ALIAS;
    exports.DOC = DOC;
    exports.MAP = MAP;
    exports.NODE_TYPE = NODE_TYPE;
    exports.PAIR = PAIR;
    exports.SCALAR = SCALAR;
    exports.SEQ = SEQ;
    exports.hasAnchor = hasAnchor;
    exports.isAlias = isAlias;
    exports.isCollection = isCollection;
    exports.isDocument = isDocument;
    exports.isMap = isMap;
    exports.isNode = isNode;
    exports.isPair = isPair;
    exports.isScalar = isScalar;
    exports.isSeq = isSeq;
  }
});

// node_modules/yaml/dist/visit.js
var require_visit = __commonJS({
  "node_modules/yaml/dist/visit.js"(exports) {
    "use strict";
    var identity = require_identity();
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove node");
    function visit(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        visit_(null, node, visitor_, Object.freeze([]));
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    function visit_(key, node, visitor, path4) {
      const ctrl = callVisitor(key, node, visitor, path4);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path4, ctrl);
        return visit_(key, ctrl, visitor, path4);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path4 = Object.freeze(path4.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path4);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path4 = Object.freeze(path4.concat(node));
          const ck = visit_("key", node.key, visitor, path4);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path4);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    async function visitAsync(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        await visitAsync_(null, node, visitor_, Object.freeze([]));
    }
    visitAsync.BREAK = BREAK;
    visitAsync.SKIP = SKIP;
    visitAsync.REMOVE = REMOVE;
    async function visitAsync_(key, node, visitor, path4) {
      const ctrl = await callVisitor(key, node, visitor, path4);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path4, ctrl);
        return visitAsync_(key, ctrl, visitor, path4);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path4 = Object.freeze(path4.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path4);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path4 = Object.freeze(path4.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path4);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path4);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    function initVisitor(visitor) {
      if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
        return Object.assign({
          Alias: visitor.Node,
          Map: visitor.Node,
          Scalar: visitor.Node,
          Seq: visitor.Node
        }, visitor.Value && {
          Map: visitor.Value,
          Scalar: visitor.Value,
          Seq: visitor.Value
        }, visitor.Collection && {
          Map: visitor.Collection,
          Seq: visitor.Collection
        }, visitor);
      }
      return visitor;
    }
    function callVisitor(key, node, visitor, path4) {
      if (typeof visitor === "function")
        return visitor(key, node, path4);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path4);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path4);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path4);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path4);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path4);
      return void 0;
    }
    function replaceNode(key, path4, node) {
      const parent = path4[path4.length - 1];
      if (identity.isCollection(parent)) {
        parent.items[key] = node;
      } else if (identity.isPair(parent)) {
        if (key === "key")
          parent.key = node;
        else
          parent.value = node;
      } else if (identity.isDocument(parent)) {
        parent.contents = node;
      } else {
        const pt = identity.isAlias(parent) ? "alias" : "scalar";
        throw new Error(`Cannot replace node with ${pt} parent`);
      }
    }
    exports.visit = visit;
    exports.visitAsync = visitAsync;
  }
});

// node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS({
  "node_modules/yaml/dist/doc/directives.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    var escapeChars = {
      "!": "%21",
      ",": "%2C",
      "[": "%5B",
      "]": "%5D",
      "{": "%7B",
      "}": "%7D"
    };
    var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
    var Directives = class _Directives {
      constructor(yaml, tags) {
        this.docStart = null;
        this.docEnd = false;
        this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
        this.tags = Object.assign({}, _Directives.defaultTags, tags);
      }
      clone() {
        const copy = new _Directives(this.yaml, this.tags);
        copy.docStart = this.docStart;
        return copy;
      }
      /**
       * During parsing, get a Directives instance for the current document and
       * update the stream state according to the current version's spec.
       */
      atDocument() {
        const res = new _Directives(this.yaml, this.tags);
        switch (this.yaml.version) {
          case "1.1":
            this.atNextDocument = true;
            break;
          case "1.2":
            this.atNextDocument = false;
            this.yaml = {
              explicit: _Directives.defaultYaml.explicit,
              version: "1.2"
            };
            this.tags = Object.assign({}, _Directives.defaultTags);
            break;
        }
        return res;
      }
      /**
       * @param onError - May be called even if the action was successful
       * @returns `true` on success
       */
      add(line, onError) {
        if (this.atNextDocument) {
          this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
          this.tags = Object.assign({}, _Directives.defaultTags);
          this.atNextDocument = false;
        }
        const parts = line.trim().split(/[ \t]+/);
        const name = parts.shift();
        switch (name) {
          case "%TAG": {
            if (parts.length !== 2) {
              onError(0, "%TAG directive should contain exactly two parts");
              if (parts.length < 2)
                return false;
            }
            const [handle, prefix] = parts;
            this.tags[handle] = prefix;
            return true;
          }
          case "%YAML": {
            this.yaml.explicit = true;
            if (parts.length !== 1) {
              onError(0, "%YAML directive should contain exactly one part");
              return false;
            }
            const [version] = parts;
            if (version === "1.1" || version === "1.2") {
              this.yaml.version = version;
              return true;
            } else {
              const isValid = /^\d+\.\d+$/.test(version);
              onError(6, `Unsupported YAML version ${version}`, isValid);
              return false;
            }
          }
          default:
            onError(0, `Unknown directive ${name}`, true);
            return false;
        }
      }
      /**
       * Resolves a tag, matching handles to those defined in %TAG directives.
       *
       * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
       *   `'!local'` tag, or `null` if unresolvable.
       */
      tagName(source, onError) {
        if (source === "!")
          return "!";
        if (source[0] !== "!") {
          onError(`Not a valid tag: ${source}`);
          return null;
        }
        if (source[1] === "<") {
          const verbatim = source.slice(2, -1);
          if (verbatim === "!" || verbatim === "!!") {
            onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
            return null;
          }
          if (source[source.length - 1] !== ">")
            onError("Verbatim tags must end with a >");
          return verbatim;
        }
        const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
        if (!suffix)
          onError(`The ${source} tag has no suffix`);
        const prefix = this.tags[handle];
        if (prefix) {
          try {
            return prefix + decodeURIComponent(suffix);
          } catch (error) {
            onError(String(error));
            return null;
          }
        }
        if (handle === "!")
          return source;
        onError(`Could not resolve tag: ${source}`);
        return null;
      }
      /**
       * Given a fully resolved tag, returns its printable string form,
       * taking into account current tag prefixes and defaults.
       */
      tagString(tag) {
        for (const [handle, prefix] of Object.entries(this.tags)) {
          if (tag.startsWith(prefix))
            return handle + escapeTagName(tag.substring(prefix.length));
        }
        return tag[0] === "!" ? tag : `!<${tag}>`;
      }
      toString(doc) {
        const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
        const tagEntries = Object.entries(this.tags);
        let tagNames;
        if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
          const tags = {};
          visit.visit(doc.contents, (_key, node) => {
            if (identity.isNode(node) && node.tag)
              tags[node.tag] = true;
          });
          tagNames = Object.keys(tags);
        } else
          tagNames = [];
        for (const [handle, prefix] of tagEntries) {
          if (handle === "!!" && prefix === "tag:yaml.org,2002:")
            continue;
          if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
            lines.push(`%TAG ${handle} ${prefix}`);
        }
        return lines.join("\n");
      }
    };
    Directives.defaultYaml = { explicit: false, version: "1.2" };
    Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
    exports.Directives = Directives;
  }
});

// node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS({
  "node_modules/yaml/dist/doc/anchors.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    function anchorIsValid(anchor) {
      if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
        const sa = JSON.stringify(anchor);
        const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
        throw new Error(msg);
      }
      return true;
    }
    function anchorNames(root) {
      const anchors = /* @__PURE__ */ new Set();
      visit.visit(root, {
        Value(_key, node) {
          if (node.anchor)
            anchors.add(node.anchor);
        }
      });
      return anchors;
    }
    function findNewAnchor(prefix, exclude) {
      for (let i = 1; true; ++i) {
        const name = `${prefix}${i}`;
        if (!exclude.has(name))
          return name;
      }
    }
    function createNodeAnchors(doc, prefix) {
      const aliasObjects = [];
      const sourceObjects = /* @__PURE__ */ new Map();
      let prevAnchors = null;
      return {
        onAnchor: (source) => {
          aliasObjects.push(source);
          prevAnchors ?? (prevAnchors = anchorNames(doc));
          const anchor = findNewAnchor(prefix, prevAnchors);
          prevAnchors.add(anchor);
          return anchor;
        },
        /**
         * With circular references, the source node is only resolved after all
         * of its child nodes are. This is why anchors are set only after all of
         * the nodes have been created.
         */
        setAnchors: () => {
          for (const source of aliasObjects) {
            const ref = sourceObjects.get(source);
            if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
              ref.node.anchor = ref.anchor;
            } else {
              const error = new Error("Failed to resolve repeated object (this should not happen)");
              error.source = source;
              throw error;
            }
          }
        },
        sourceObjects
      };
    }
    exports.anchorIsValid = anchorIsValid;
    exports.anchorNames = anchorNames;
    exports.createNodeAnchors = createNodeAnchors;
    exports.findNewAnchor = findNewAnchor;
  }
});

// node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS({
  "node_modules/yaml/dist/doc/applyReviver.js"(exports) {
    "use strict";
    function applyReviver(reviver, obj, key, val) {
      if (val && typeof val === "object") {
        if (Array.isArray(val)) {
          for (let i = 0, len = val.length; i < len; ++i) {
            const v0 = val[i];
            const v1 = applyReviver(reviver, val, String(i), v0);
            if (v1 === void 0)
              delete val[i];
            else if (v1 !== v0)
              val[i] = v1;
          }
        } else if (val instanceof Map) {
          for (const k2 of Array.from(val.keys())) {
            const v0 = val.get(k2);
            const v1 = applyReviver(reviver, val, k2, v0);
            if (v1 === void 0)
              val.delete(k2);
            else if (v1 !== v0)
              val.set(k2, v1);
          }
        } else if (val instanceof Set) {
          for (const v0 of Array.from(val)) {
            const v1 = applyReviver(reviver, val, v0, v0);
            if (v1 === void 0)
              val.delete(v0);
            else if (v1 !== v0) {
              val.delete(v0);
              val.add(v1);
            }
          }
        } else {
          for (const [k2, v0] of Object.entries(val)) {
            const v1 = applyReviver(reviver, val, k2, v0);
            if (v1 === void 0)
              delete val[k2];
            else if (v1 !== v0)
              val[k2] = v1;
          }
        }
      }
      return reviver.call(obj, key, val);
    }
    exports.applyReviver = applyReviver;
  }
});

// node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS({
  "node_modules/yaml/dist/nodes/toJS.js"(exports) {
    "use strict";
    var identity = require_identity();
    function toJS(value, arg, ctx) {
      if (Array.isArray(value))
        return value.map((v, i) => toJS(v, String(i), ctx));
      if (value && typeof value.toJSON === "function") {
        if (!ctx || !identity.hasAnchor(value))
          return value.toJSON(arg, ctx);
        const data = { aliasCount: 0, count: 1, res: void 0 };
        ctx.anchors.set(value, data);
        ctx.onCreate = (res2) => {
          data.res = res2;
          delete ctx.onCreate;
        };
        const res = value.toJSON(arg, ctx);
        if (ctx.onCreate)
          ctx.onCreate(res);
        return res;
      }
      if (typeof value === "bigint" && !ctx?.keep)
        return Number(value);
      return value;
    }
    exports.toJS = toJS;
  }
});

// node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS({
  "node_modules/yaml/dist/nodes/Node.js"(exports) {
    "use strict";
    var applyReviver = require_applyReviver();
    var identity = require_identity();
    var toJS = require_toJS();
    var NodeBase = class {
      constructor(type) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: type });
      }
      /** Create a copy of this node.  */
      clone() {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** A plain JavaScript representation of this node. */
      toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        if (!identity.isDocument(doc))
          throw new TypeError("A document argument is required");
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc,
          keep: true,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this, "", ctx);
        if (typeof onAnchor === "function")
          for (const { count: count3, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count3);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
    };
    exports.NodeBase = NodeBase;
  }
});

// node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS({
  "node_modules/yaml/dist/nodes/Alias.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var visit = require_visit();
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var Alias = class extends Node.NodeBase {
      constructor(source) {
        super(identity.ALIAS);
        this.source = source;
        Object.defineProperty(this, "tag", {
          set() {
            throw new Error("Alias nodes cannot have tags");
          }
        });
      }
      /**
       * Resolve the value of this alias within `doc`, finding the last
       * instance of the `source` anchor before this node.
       */
      resolve(doc, ctx) {
        if (ctx?.maxAliasCount === 0)
          throw new ReferenceError("Alias resolution is disabled");
        let nodes;
        if (ctx?.aliasResolveCache) {
          nodes = ctx.aliasResolveCache;
        } else {
          nodes = [];
          visit.visit(doc, {
            Node: (_key, node) => {
              if (identity.isAlias(node) || identity.hasAnchor(node))
                nodes.push(node);
            }
          });
          if (ctx)
            ctx.aliasResolveCache = nodes;
        }
        let found = void 0;
        for (const node of nodes) {
          if (node === this)
            break;
          if (node.anchor === this.source)
            found = node;
        }
        if (found && ctx) {
          const { anchors: anchors2, doc: doc2, maxAliasCount } = ctx;
          let data = anchors2.get(found);
          if (!data) {
            toJS.toJS(found, null, ctx);
            data = anchors2.get(found);
          }
          if (data?.res === void 0) {
            const msg = "This should not happen: Alias anchor was not resolved?";
            throw new ReferenceError(msg);
          }
          if (maxAliasCount >= 0) {
            data.count += 1;
            if (data.aliasCount === 0)
              data.aliasCount = getAliasCount(doc2, found, anchors2);
            if (data.count * data.aliasCount > maxAliasCount) {
              const msg = "Excessive alias count indicates a resource exhaustion attack";
              throw new ReferenceError(msg);
            }
          }
        }
        return found;
      }
      toJSON(_arg, ctx) {
        if (!ctx)
          return { source: this.source };
        const source = this.resolve(ctx.doc, ctx);
        if (!source) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new ReferenceError(msg);
        }
        return ctx.anchors.get(source).res;
      }
      toString(ctx, _onComment, _onChompKeep) {
        const src = `*${this.source}`;
        if (ctx) {
          anchors.anchorIsValid(this.source);
          if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
            const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
            throw new Error(msg);
          }
          if (ctx.implicitKey)
            return `${src} `;
        }
        return src;
      }
    };
    function getAliasCount(doc, node, anchors2) {
      if (identity.isAlias(node)) {
        const source = node.resolve(doc);
        const anchor = anchors2 && source && anchors2.get(source);
        return anchor ? anchor.count * anchor.aliasCount : 0;
      } else if (identity.isCollection(node)) {
        let count3 = 0;
        for (const item of node.items) {
          const c = getAliasCount(doc, item, anchors2);
          if (c > count3)
            count3 = c;
        }
        return count3;
      } else if (identity.isPair(node)) {
        const kc = getAliasCount(doc, node.key, anchors2);
        const vc = getAliasCount(doc, node.value, anchors2);
        return Math.max(kc, vc);
      }
      return 1;
    }
    exports.Alias = Alias;
  }
});

// node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS({
  "node_modules/yaml/dist/nodes/Scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
    var Scalar = class extends Node.NodeBase {
      constructor(value) {
        super(identity.SCALAR);
        this.value = value;
      }
      toJSON(arg, ctx) {
        return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
      }
      toString() {
        return String(this.value);
      }
    };
    Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
    Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
    Scalar.PLAIN = "PLAIN";
    Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
    Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
    exports.Scalar = Scalar;
    exports.isScalarValue = isScalarValue;
  }
});

// node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS({
  "node_modules/yaml/dist/doc/createNode.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var defaultTagPrefix = "tag:yaml.org,2002:";
    function findTagObject(value, tagName, tags) {
      if (tagName) {
        const match = tags.filter((t) => t.tag === tagName);
        const tagObj = match.find((t) => !t.format) ?? match[0];
        if (!tagObj)
          throw new Error(`Tag ${tagName} not found`);
        return tagObj;
      }
      return tags.find((t) => t.identify?.(value) && !t.format);
    }
    function createNode(value, tagName, ctx) {
      if (identity.isDocument(value))
        value = value.contents;
      if (identity.isNode(value))
        return value;
      if (identity.isPair(value)) {
        const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
        map.items.push(value);
        return map;
      }
      if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
        value = value.valueOf();
      }
      const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
      let ref = void 0;
      if (aliasDuplicateObjects && value && typeof value === "object") {
        ref = sourceObjects.get(value);
        if (ref) {
          ref.anchor ?? (ref.anchor = onAnchor(value));
          return new Alias.Alias(ref.anchor);
        } else {
          ref = { anchor: null, node: null };
          sourceObjects.set(value, ref);
        }
      }
      if (tagName?.startsWith("!!"))
        tagName = defaultTagPrefix + tagName.slice(2);
      let tagObj = findTagObject(value, tagName, schema.tags);
      if (!tagObj) {
        if (value && typeof value.toJSON === "function") {
          value = value.toJSON();
        }
        if (!value || typeof value !== "object") {
          const node2 = new Scalar.Scalar(value);
          if (ref)
            ref.node = node2;
          return node2;
        }
        tagObj = value instanceof Map ? schema[identity.MAP] : Symbol.iterator in Object(value) ? schema[identity.SEQ] : schema[identity.MAP];
      }
      if (onTagObj) {
        onTagObj(tagObj);
        delete ctx.onTagObj;
      }
      const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
      if (tagName)
        node.tag = tagName;
      else if (!tagObj.default)
        node.tag = tagObj.tag;
      if (ref)
        ref.node = node;
      return node;
    }
    exports.createNode = createNode;
  }
});

// node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS({
  "node_modules/yaml/dist/nodes/Collection.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var identity = require_identity();
    var Node = require_Node();
    function collectionFromPath(schema, path4, value) {
      let v = value;
      for (let i = path4.length - 1; i >= 0; --i) {
        const k2 = path4[i];
        if (typeof k2 === "number" && Number.isInteger(k2) && k2 >= 0) {
          const a = [];
          a[k2] = v;
          v = a;
        } else {
          v = /* @__PURE__ */ new Map([[k2, v]]);
        }
      }
      return createNode.createNode(v, void 0, {
        aliasDuplicateObjects: false,
        keepUndefined: false,
        onAnchor: () => {
          throw new Error("This should not happen, please report a bug.");
        },
        schema,
        sourceObjects: /* @__PURE__ */ new Map()
      });
    }
    var isEmptyPath = (path4) => path4 == null || typeof path4 === "object" && !!path4[Symbol.iterator]().next().done;
    var Collection = class extends Node.NodeBase {
      constructor(type, schema) {
        super(type);
        Object.defineProperty(this, "schema", {
          value: schema,
          configurable: true,
          enumerable: false,
          writable: true
        });
      }
      /**
       * Create a copy of this collection.
       *
       * @param schema - If defined, overwrites the original's schema
       */
      clone(schema) {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (schema)
          copy.schema = schema;
        copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /**
       * Adds a value to the collection. For `!!map` and `!!omap` the value must
       * be a Pair instance or a `{ key, value }` object, which may not have a key
       * that already exists in the map.
       */
      addIn(path4, value) {
        if (isEmptyPath(path4))
          this.add(value);
        else {
          const [key, ...rest] = path4;
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.addIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
      /**
       * Removes a value from the collection.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path4) {
        const [key, ...rest] = path4;
        if (rest.length === 0)
          return this.delete(key);
        const node = this.get(key, true);
        if (identity.isCollection(node))
          return node.deleteIn(rest);
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path4, keepScalar) {
        const [key, ...rest] = path4;
        const node = this.get(key, true);
        if (rest.length === 0)
          return !keepScalar && identity.isScalar(node) ? node.value : node;
        else
          return identity.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
      }
      hasAllNullValues(allowScalar) {
        return this.items.every((node) => {
          if (!identity.isPair(node))
            return false;
          const n = node.value;
          return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
        });
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       */
      hasIn(path4) {
        const [key, ...rest] = path4;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path4, value) {
        const [key, ...rest] = path4;
        if (rest.length === 0) {
          this.set(key, value);
        } else {
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.setIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
    };
    exports.Collection = Collection;
    exports.collectionFromPath = collectionFromPath;
    exports.isEmptyPath = isEmptyPath;
  }
});

// node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyComment.js"(exports) {
    "use strict";
    var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
    function indentComment(comment, indent) {
      if (/^\n+$/.test(comment))
        return comment.substring(1);
      return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
    }
    var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
    exports.indentComment = indentComment;
    exports.lineComment = lineComment;
    exports.stringifyComment = stringifyComment;
  }
});

// node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS({
  "node_modules/yaml/dist/stringify/foldFlowLines.js"(exports) {
    "use strict";
    var FOLD_FLOW = "flow";
    var FOLD_BLOCK = "block";
    var FOLD_QUOTED = "quoted";
    function foldFlowLines(text2, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
      if (!lineWidth || lineWidth < 0)
        return text2;
      if (lineWidth < minContentWidth)
        minContentWidth = 0;
      const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
      if (text2.length <= endStep)
        return text2;
      const folds = [];
      const escapedFolds = {};
      let end = lineWidth - indent.length;
      if (typeof indentAtStart === "number") {
        if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
          folds.push(0);
        else
          end = lineWidth - indentAtStart;
      }
      let split = void 0;
      let prev = void 0;
      let overflow = false;
      let i = -1;
      let escStart = -1;
      let escEnd = -1;
      if (mode === FOLD_BLOCK) {
        i = consumeMoreIndentedLines(text2, i, indent.length);
        if (i !== -1)
          end = i + endStep;
      }
      for (let ch; ch = text2[i += 1]; ) {
        if (mode === FOLD_QUOTED && ch === "\\") {
          escStart = i;
          switch (text2[i + 1]) {
            case "x":
              i += 3;
              break;
            case "u":
              i += 5;
              break;
            case "U":
              i += 9;
              break;
            default:
              i += 1;
          }
          escEnd = i;
        }
        if (ch === "\n") {
          if (mode === FOLD_BLOCK)
            i = consumeMoreIndentedLines(text2, i, indent.length);
          end = i + indent.length + endStep;
          split = void 0;
        } else {
          if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
            const next = text2[i + 1];
            if (next && next !== " " && next !== "\n" && next !== "	")
              split = i;
          }
          if (i >= end) {
            if (split) {
              folds.push(split);
              end = split + endStep;
              split = void 0;
            } else if (mode === FOLD_QUOTED) {
              while (prev === " " || prev === "	") {
                prev = ch;
                ch = text2[i += 1];
                overflow = true;
              }
              const j = i > escEnd + 1 ? i - 2 : escStart - 1;
              if (escapedFolds[j])
                return text2;
              folds.push(j);
              escapedFolds[j] = true;
              end = j + endStep;
              split = void 0;
            } else {
              overflow = true;
            }
          }
        }
        prev = ch;
      }
      if (overflow && onOverflow)
        onOverflow();
      if (folds.length === 0)
        return text2;
      if (onFold)
        onFold();
      let res = text2.slice(0, folds[0]);
      for (let i2 = 0; i2 < folds.length; ++i2) {
        const fold = folds[i2];
        const end2 = folds[i2 + 1] || text2.length;
        if (fold === 0)
          res = `
${indent}${text2.slice(0, end2)}`;
        else {
          if (mode === FOLD_QUOTED && escapedFolds[fold])
            res += `${text2[fold]}\\`;
          res += `
${indent}${text2.slice(fold + 1, end2)}`;
        }
      }
      return res;
    }
    function consumeMoreIndentedLines(text2, i, indent) {
      let end = i;
      let start = i + 1;
      let ch = text2[start];
      while (ch === " " || ch === "	") {
        if (i < start + indent) {
          ch = text2[++i];
        } else {
          do {
            ch = text2[++i];
          } while (ch && ch !== "\n");
          end = i;
          start = i + 1;
          ch = text2[start];
        }
      }
      return end;
    }
    exports.FOLD_BLOCK = FOLD_BLOCK;
    exports.FOLD_FLOW = FOLD_FLOW;
    exports.FOLD_QUOTED = FOLD_QUOTED;
    exports.foldFlowLines = foldFlowLines;
  }
});

// node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyString.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var foldFlowLines = require_foldFlowLines();
    var getFoldOptions = (ctx, isBlock) => ({
      indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
      lineWidth: ctx.options.lineWidth,
      minContentWidth: ctx.options.minContentWidth
    });
    var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
    function lineLengthOverLimit(str, lineWidth, indentLength) {
      if (!lineWidth || lineWidth < 0)
        return false;
      const limit = lineWidth - indentLength;
      const strLen = str.length;
      if (strLen <= limit)
        return false;
      for (let i = 0, start = 0; i < strLen; ++i) {
        if (str[i] === "\n") {
          if (i - start > limit)
            return true;
          start = i + 1;
          if (strLen - start <= limit)
            return false;
        }
      }
      return true;
    }
    function doubleQuotedString(value, ctx) {
      const json = JSON.stringify(value);
      if (ctx.options.doubleQuotedAsJSON)
        return json;
      const { implicitKey } = ctx;
      const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      let str = "";
      let start = 0;
      for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
        if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
          str += json.slice(start, i) + "\\ ";
          i += 1;
          start = i;
          ch = "\\";
        }
        if (ch === "\\")
          switch (json[i + 1]) {
            case "u":
              {
                str += json.slice(start, i);
                const code = json.substr(i + 2, 4);
                switch (code) {
                  case "0000":
                    str += "\\0";
                    break;
                  case "0007":
                    str += "\\a";
                    break;
                  case "000b":
                    str += "\\v";
                    break;
                  case "001b":
                    str += "\\e";
                    break;
                  case "0085":
                    str += "\\N";
                    break;
                  case "00a0":
                    str += "\\_";
                    break;
                  case "2028":
                    str += "\\L";
                    break;
                  case "2029":
                    str += "\\P";
                    break;
                  default:
                    if (code.substr(0, 2) === "00")
                      str += "\\x" + code.substr(2);
                    else
                      str += json.substr(i, 6);
                }
                i += 5;
                start = i + 1;
              }
              break;
            case "n":
              if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                i += 1;
              } else {
                str += json.slice(start, i) + "\n\n";
                while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                  str += "\n";
                  i += 2;
                }
                str += indent;
                if (json[i + 2] === " ")
                  str += "\\";
                i += 1;
                start = i + 1;
              }
              break;
            default:
              i += 1;
          }
      }
      str = start ? str + json.slice(start) : json;
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
    }
    function singleQuotedString(value, ctx) {
      if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
        return doubleQuotedString(value, ctx);
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
      return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function quotedString(value, ctx) {
      const { singleQuote } = ctx.options;
      let qs;
      if (singleQuote === false)
        qs = doubleQuotedString;
      else {
        const hasDouble = value.includes('"');
        const hasSingle = value.includes("'");
        if (hasDouble && !hasSingle)
          qs = singleQuotedString;
        else if (hasSingle && !hasDouble)
          qs = doubleQuotedString;
        else
          qs = singleQuote ? singleQuotedString : doubleQuotedString;
      }
      return qs(value, ctx);
    }
    var blockEndNewlines;
    try {
      blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
    } catch {
      blockEndNewlines = /\n+(?!\n|$)/g;
    }
    function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
      const { blockQuote, commentString, lineWidth } = ctx.options;
      if (!blockQuote || /\n[\t ]+$/.test(value)) {
        return quotedString(value, ctx);
      }
      const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
      const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
      if (!value)
        return literal ? "|\n" : ">\n";
      let chomp;
      let endStart;
      for (endStart = value.length; endStart > 0; --endStart) {
        const ch = value[endStart - 1];
        if (ch !== "\n" && ch !== "	" && ch !== " ")
          break;
      }
      let end = value.substring(endStart);
      const endNlPos = end.indexOf("\n");
      if (endNlPos === -1) {
        chomp = "-";
      } else if (value === end || endNlPos !== end.length - 1) {
        chomp = "+";
        if (onChompKeep)
          onChompKeep();
      } else {
        chomp = "";
      }
      if (end) {
        value = value.slice(0, -end.length);
        if (end[end.length - 1] === "\n")
          end = end.slice(0, -1);
        end = end.replace(blockEndNewlines, `$&${indent}`);
      }
      let startWithSpace = false;
      let startEnd;
      let startNlPos = -1;
      for (startEnd = 0; startEnd < value.length; ++startEnd) {
        const ch = value[startEnd];
        if (ch === " ")
          startWithSpace = true;
        else if (ch === "\n")
          startNlPos = startEnd;
        else
          break;
      }
      let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
      if (start) {
        value = value.substring(start.length);
        start = start.replace(/\n+/g, `$&${indent}`);
      }
      const indentSize = indent ? "2" : "1";
      let header = (startWithSpace ? indentSize : "") + chomp;
      if (comment) {
        header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
        if (onComment)
          onComment();
      }
      if (!literal) {
        const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
        let literalFallback = false;
        const foldOptions = getFoldOptions(ctx, true);
        if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
          foldOptions.onOverflow = () => {
            literalFallback = true;
          };
        }
        const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
        if (!literalFallback)
          return `>${header}
${indent}${body}`;
      }
      value = value.replace(/\n+/g, `$&${indent}`);
      return `|${header}
${indent}${start}${value}${end}`;
    }
    function plainString(item, ctx, onComment, onChompKeep) {
      const { type, value } = item;
      const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
      if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
        return quotedString(value, ctx);
      }
      if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
        return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
      }
      if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes("\n")) {
        return blockString(item, ctx, onComment, onChompKeep);
      }
      if (containsDocumentMarker(value)) {
        if (indent === "") {
          ctx.forceBlockIndent = true;
          return blockString(item, ctx, onComment, onChompKeep);
        } else if (implicitKey && indent === indentStep) {
          return quotedString(value, ctx);
        }
      }
      const str = value.replace(/\n+/g, `$&
${indent}`);
      if (actualString) {
        const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
        const { compat, tags } = ctx.doc.schema;
        if (tags.some(test) || compat?.some(test))
          return quotedString(value, ctx);
      }
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function stringifyString(item, ctx, onComment, onChompKeep) {
      const { implicitKey, inFlow } = ctx;
      const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
      let { type } = item;
      if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
        if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
          type = Scalar.Scalar.QUOTE_DOUBLE;
      }
      const _stringify = (_type) => {
        switch (_type) {
          case Scalar.Scalar.BLOCK_FOLDED:
          case Scalar.Scalar.BLOCK_LITERAL:
            return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
          case Scalar.Scalar.QUOTE_DOUBLE:
            return doubleQuotedString(ss.value, ctx);
          case Scalar.Scalar.QUOTE_SINGLE:
            return singleQuotedString(ss.value, ctx);
          case Scalar.Scalar.PLAIN:
            return plainString(ss, ctx, onComment, onChompKeep);
          default:
            return null;
        }
      };
      let res = _stringify(type);
      if (res === null) {
        const { defaultKeyType, defaultStringType } = ctx.options;
        const t = implicitKey && defaultKeyType || defaultStringType;
        res = _stringify(t);
        if (res === null)
          throw new Error(`Unsupported default string type ${t}`);
      }
      return res;
    }
    exports.stringifyString = stringifyString;
  }
});

// node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS({
  "node_modules/yaml/dist/stringify/stringify.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var identity = require_identity();
    var stringifyComment = require_stringifyComment();
    var stringifyString = require_stringifyString();
    function createStringifyContext(doc, options) {
      const opt = Object.assign({
        blockQuote: true,
        commentString: stringifyComment.stringifyComment,
        defaultKeyType: null,
        defaultStringType: "PLAIN",
        directives: null,
        doubleQuotedAsJSON: false,
        doubleQuotedMinMultiLineLength: 40,
        falseStr: "false",
        flowCollectionPadding: true,
        indentSeq: true,
        lineWidth: 80,
        minContentWidth: 20,
        nullStr: "null",
        simpleKeys: false,
        singleQuote: null,
        trailingComma: false,
        trueStr: "true",
        verifyAliasOrder: true
      }, doc.schema.toStringOptions, options);
      let inFlow;
      switch (opt.collectionStyle) {
        case "block":
          inFlow = false;
          break;
        case "flow":
          inFlow = true;
          break;
        default:
          inFlow = null;
      }
      return {
        anchors: /* @__PURE__ */ new Set(),
        doc,
        flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
        indent: "",
        indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
        inFlow,
        options: opt
      };
    }
    function getTagObject(tags, item) {
      if (item.tag) {
        const match = tags.filter((t) => t.tag === item.tag);
        if (match.length > 0)
          return match.find((t) => t.format === item.format) ?? match[0];
      }
      let tagObj = void 0;
      let obj;
      if (identity.isScalar(item)) {
        obj = item.value;
        let match = tags.filter((t) => t.identify?.(obj));
        if (match.length > 1) {
          const testMatch = match.filter((t) => t.test);
          if (testMatch.length > 0)
            match = testMatch;
        }
        tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
      } else {
        obj = item;
        tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
      }
      if (!tagObj) {
        const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
        throw new Error(`Tag not resolved for ${name} value`);
      }
      return tagObj;
    }
    function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
      if (!doc.directives)
        return "";
      const props = [];
      const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
      if (anchor && anchors.anchorIsValid(anchor)) {
        anchors$1.add(anchor);
        props.push(`&${anchor}`);
      }
      const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
      if (tag)
        props.push(doc.directives.tagString(tag));
      return props.join(" ");
    }
    function stringify(item, ctx, onComment, onChompKeep) {
      if (identity.isPair(item))
        return item.toString(ctx, onComment, onChompKeep);
      if (identity.isAlias(item)) {
        if (ctx.doc.directives)
          return item.toString(ctx);
        if (ctx.resolvedAliases?.has(item)) {
          throw new TypeError(`Cannot stringify circular structure without alias nodes`);
        } else {
          if (ctx.resolvedAliases)
            ctx.resolvedAliases.add(item);
          else
            ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
          item = item.resolve(ctx.doc);
        }
      }
      let tagObj = void 0;
      const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
      tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
      const props = stringifyProps(node, tagObj, ctx);
      if (props.length > 0)
        ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
      const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
      if (!props)
        return str;
      return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
    }
    exports.createStringifyContext = createStringifyContext;
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyPair.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
      const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
      let keyComment = identity.isNode(key) && key.comment || null;
      if (simpleKeys) {
        if (keyComment) {
          throw new Error("With simple keys, key nodes cannot have comments");
        }
        if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
          const msg = "With simple keys, collection cannot be used as a key value";
          throw new Error(msg);
        }
      }
      let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
      ctx = Object.assign({}, ctx, {
        allNullValues: false,
        implicitKey: !explicitKey && (simpleKeys || !allNullValues),
        indent: indent + indentStep
      });
      let keyCommentDone = false;
      let chompKeep = false;
      let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
      if (!explicitKey && !ctx.inFlow && str.length > 1024) {
        if (simpleKeys)
          throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
        explicitKey = true;
      }
      if (ctx.inFlow) {
        if (allNullValues || value == null) {
          if (keyCommentDone && onComment)
            onComment();
          return str === "" ? "?" : explicitKey ? `? ${str}` : str;
        }
      } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
        str = `? ${str}`;
        if (keyComment && !keyCommentDone) {
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        } else if (chompKeep && onChompKeep)
          onChompKeep();
        return str;
      }
      if (keyCommentDone)
        keyComment = null;
      if (explicitKey) {
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        str = `? ${str}
${indent}:`;
      } else {
        str = `${str}:`;
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      }
      let vsb, vcb, valueComment;
      if (identity.isNode(value)) {
        vsb = !!value.spaceBefore;
        vcb = value.commentBefore;
        valueComment = value.comment;
      } else {
        vsb = false;
        vcb = null;
        valueComment = null;
        if (value && typeof value === "object")
          value = doc.createNode(value);
      }
      ctx.implicitKey = false;
      if (!explicitKey && !keyComment && identity.isScalar(value))
        ctx.indentAtStart = str.length + 1;
      chompKeep = false;
      if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
        ctx.indent = ctx.indent.substring(2);
      }
      let valueCommentDone = false;
      const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
      let ws = " ";
      if (keyComment || vsb || vcb) {
        ws = vsb ? "\n" : "";
        if (vcb) {
          const cs = commentString(vcb);
          ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
        }
        if (valueStr === "" && !ctx.inFlow) {
          if (ws === "\n" && valueComment)
            ws = "\n\n";
        } else {
          ws += `
${ctx.indent}`;
        }
      } else if (!explicitKey && identity.isCollection(value)) {
        const vs0 = valueStr[0];
        const nl0 = valueStr.indexOf("\n");
        const hasNewline = nl0 !== -1;
        const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
        if (hasNewline || !flow) {
          let hasPropsLine = false;
          if (hasNewline && (vs0 === "&" || vs0 === "!")) {
            let sp0 = valueStr.indexOf(" ");
            if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
              sp0 = valueStr.indexOf(" ", sp0 + 1);
            }
            if (sp0 === -1 || nl0 < sp0)
              hasPropsLine = true;
          }
          if (!hasPropsLine)
            ws = `
${ctx.indent}`;
        }
      } else if (valueStr === "" || valueStr[0] === "\n") {
        ws = "";
      }
      str += ws + valueStr;
      if (ctx.inFlow) {
        if (valueCommentDone && onComment)
          onComment();
      } else if (valueComment && !valueCommentDone) {
        str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
      } else if (chompKeep && onChompKeep) {
        onChompKeep();
      }
      return str;
    }
    exports.stringifyPair = stringifyPair;
  }
});

// node_modules/yaml/dist/log.js
var require_log = __commonJS({
  "node_modules/yaml/dist/log.js"(exports) {
    "use strict";
    var node_process = __require("process");
    function debug(logLevel, ...messages) {
      if (logLevel === "debug")
        console.log(...messages);
    }
    function warn(logLevel, warning) {
      if (logLevel === "debug" || logLevel === "warn") {
        if (typeof node_process.emitWarning === "function")
          node_process.emitWarning(warning);
        else
          console.warn(warning);
      }
    }
    exports.debug = debug;
    exports.warn = warn;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var MERGE_KEY = "<<";
    var merge = {
      identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
      default: "key",
      tag: "tag:yaml.org,2002:merge",
      test: /^<<$/,
      resolve: () => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
        addToJSMap: addMergeToJSMap
      }),
      stringify: () => MERGE_KEY
    };
    var isMergeKey = (ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
    function addMergeToJSMap(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (identity.isSeq(source))
        for (const it of source.items)
          mergeValue(ctx, map, it);
      else if (Array.isArray(source))
        for (const it of source)
          mergeValue(ctx, map, it);
      else
        mergeValue(ctx, map, source);
    }
    function mergeValue(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (!identity.isMap(source))
        throw new Error("Merge sources must be maps or map aliases");
      const srcMap = source.toJSON(null, ctx, Map);
      for (const [key, value2] of srcMap) {
        if (map instanceof Map) {
          if (!map.has(key))
            map.set(key, value2);
        } else if (map instanceof Set) {
          map.add(key);
        } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
          Object.defineProperty(map, key, {
            value: value2,
            writable: true,
            enumerable: true,
            configurable: true
          });
        }
      }
      return map;
    }
    function resolveAliasValue(ctx, value) {
      return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
    }
    exports.addMergeToJSMap = addMergeToJSMap;
    exports.isMergeKey = isMergeKey;
    exports.merge = merge;
  }
});

// node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS({
  "node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports) {
    "use strict";
    var log = require_log();
    var merge = require_merge();
    var stringify = require_stringify();
    var identity = require_identity();
    var toJS = require_toJS();
    function addPairToJSMap(ctx, map, { key, value }) {
      if (identity.isNode(key) && key.addToJSMap)
        key.addToJSMap(ctx, map, value);
      else if (merge.isMergeKey(ctx, key))
        merge.addMergeToJSMap(ctx, map, value);
      else {
        const jsKey = toJS.toJS(key, "", ctx);
        if (map instanceof Map) {
          map.set(jsKey, toJS.toJS(value, jsKey, ctx));
        } else if (map instanceof Set) {
          map.add(jsKey);
        } else {
          const stringKey = stringifyKey(key, jsKey, ctx);
          const jsValue = toJS.toJS(value, stringKey, ctx);
          if (stringKey in map)
            Object.defineProperty(map, stringKey, {
              value: jsValue,
              writable: true,
              enumerable: true,
              configurable: true
            });
          else
            map[stringKey] = jsValue;
        }
      }
      return map;
    }
    function stringifyKey(key, jsKey, ctx) {
      if (jsKey === null)
        return "";
      if (typeof jsKey !== "object")
        return String(jsKey);
      if (identity.isNode(key) && ctx?.doc) {
        const strCtx = stringify.createStringifyContext(ctx.doc, {});
        strCtx.anchors = /* @__PURE__ */ new Set();
        for (const node of ctx.anchors.keys())
          strCtx.anchors.add(node.anchor);
        strCtx.inFlow = true;
        strCtx.inStringifyKey = true;
        const strKey = key.toString(strCtx);
        if (!ctx.mapKeyWarned) {
          let jsonStr = JSON.stringify(strKey);
          if (jsonStr.length > 40)
            jsonStr = jsonStr.substring(0, 36) + '..."';
          log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
          ctx.mapKeyWarned = true;
        }
        return strKey;
      }
      return JSON.stringify(jsKey);
    }
    exports.addPairToJSMap = addPairToJSMap;
  }
});

// node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS({
  "node_modules/yaml/dist/nodes/Pair.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyPair = require_stringifyPair();
    var addPairToJSMap = require_addPairToJSMap();
    var identity = require_identity();
    function createPair(key, value, ctx) {
      const k2 = createNode.createNode(key, void 0, ctx);
      const v = createNode.createNode(value, void 0, ctx);
      return new Pair(k2, v);
    }
    var Pair = class _Pair {
      constructor(key, value = null) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
        this.key = key;
        this.value = value;
      }
      clone(schema) {
        let { key, value } = this;
        if (identity.isNode(key))
          key = key.clone(schema);
        if (identity.isNode(value))
          value = value.clone(schema);
        return new _Pair(key, value);
      }
      toJSON(_, ctx) {
        const pair2 = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        return addPairToJSMap.addPairToJSMap(ctx, pair2, this);
      }
      toString(ctx, onComment, onChompKeep) {
        return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
      }
    };
    exports.Pair = Pair;
    exports.createPair = createPair;
  }
});

// node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyCollection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyCollection(collection, ctx, options) {
      const flow = ctx.inFlow ?? collection.flow;
      const stringify2 = flow ? stringifyFlowCollection : stringifyBlockCollection;
      return stringify2(collection, ctx, options);
    }
    function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
      const { indent, options: { commentString } } = ctx;
      const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
      let chompKeep = false;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment2 = null;
        if (identity.isNode(item)) {
          if (!chompKeep && item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
          if (item.comment)
            comment2 = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (!chompKeep && ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
          }
        }
        chompKeep = false;
        let str2 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
        if (comment2)
          str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment2));
        if (chompKeep && comment2)
          chompKeep = false;
        lines.push(blockItemPrefix + str2);
      }
      let str;
      if (lines.length === 0) {
        str = flowChars.start + flowChars.end;
      } else {
        str = lines[0];
        for (let i = 1; i < lines.length; ++i) {
          const line = lines[i];
          str += line ? `
${indent}${line}` : "\n";
        }
      }
      if (comment) {
        str += "\n" + stringifyComment.indentComment(commentString(comment), indent);
        if (onComment)
          onComment();
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
      const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
      itemIndent += indentStep;
      const itemCtx = Object.assign({}, ctx, {
        indent: itemIndent,
        inFlow: true,
        type: null
      });
      let reqNewline = false;
      let linesAtValue = 0;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment = null;
        if (identity.isNode(item)) {
          if (item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, false);
          if (item.comment)
            comment = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, false);
            if (ik.comment)
              reqNewline = true;
          }
          const iv = identity.isNode(item.value) ? item.value : null;
          if (iv) {
            if (iv.comment)
              comment = iv.comment;
            if (iv.commentBefore)
              reqNewline = true;
          } else if (item.value == null && ik?.comment) {
            comment = ik.comment;
          }
        }
        if (comment)
          reqNewline = true;
        let str = stringify.stringify(item, itemCtx, () => comment = null);
        reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
        if (i < items.length - 1) {
          str += ",";
        } else if (ctx.options.trailingComma) {
          if (ctx.options.lineWidth > 0) {
            reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
          }
          if (reqNewline) {
            str += ",";
          }
        }
        if (comment)
          str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
        lines.push(str);
        linesAtValue = lines.length;
      }
      const { start, end } = flowChars;
      if (lines.length === 0) {
        return start + end;
      } else {
        if (!reqNewline) {
          const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
          reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
        }
        if (reqNewline) {
          let str = start;
          for (const line of lines)
            str += line ? `
${indentStep}${indent}${line}` : "\n";
          return `${str}
${indent}${end}`;
        } else {
          return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
        }
      }
    }
    function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
      if (comment && chompKeep)
        comment = comment.replace(/^\n+/, "");
      if (comment) {
        const ic = stringifyComment.indentComment(commentString(comment), indent);
        lines.push(ic.trimStart());
      }
    }
    exports.stringifyCollection = stringifyCollection;
  }
});

// node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLMap.js"(exports) {
    "use strict";
    var stringifyCollection = require_stringifyCollection();
    var addPairToJSMap = require_addPairToJSMap();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    function findPair(items, key) {
      const k2 = identity.isScalar(key) ? key.value : key;
      for (const it of items) {
        if (identity.isPair(it)) {
          if (it.key === key || it.key === k2)
            return it;
          if (identity.isScalar(it.key) && it.key.value === k2)
            return it;
        }
      }
      return void 0;
    }
    var YAMLMap = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:map";
      }
      constructor(schema) {
        super(identity.MAP, schema);
        this.items = [];
      }
      /**
       * A generic collection parsing method that can be extended
       * to other node classes that inherit from YAMLMap
       */
      static from(schema, obj, ctx) {
        const { keepUndefined, replacer } = ctx;
        const map = new this(schema);
        const add = (key, value) => {
          if (typeof replacer === "function")
            value = replacer.call(obj, key, value);
          else if (Array.isArray(replacer) && !replacer.includes(key))
            return;
          if (value !== void 0 || keepUndefined)
            map.items.push(Pair.createPair(key, value, ctx));
        };
        if (obj instanceof Map) {
          for (const [key, value] of obj)
            add(key, value);
        } else if (obj && typeof obj === "object") {
          for (const key of Object.keys(obj))
            add(key, obj[key]);
        }
        if (typeof schema.sortMapEntries === "function") {
          map.items.sort(schema.sortMapEntries);
        }
        return map;
      }
      /**
       * Adds a value to the collection.
       *
       * @param overwrite - If not set `true`, using a key that is already in the
       *   collection will throw. Otherwise, overwrites the previous value.
       */
      add(pair2, overwrite) {
        let _pair;
        if (identity.isPair(pair2))
          _pair = pair2;
        else if (!pair2 || typeof pair2 !== "object" || !("key" in pair2)) {
          _pair = new Pair.Pair(pair2, pair2?.value);
        } else
          _pair = new Pair.Pair(pair2.key, pair2.value);
        const prev = findPair(this.items, _pair.key);
        const sortEntries = this.schema?.sortMapEntries;
        if (prev) {
          if (!overwrite)
            throw new Error(`Key ${_pair.key} already set`);
          if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
            prev.value.value = _pair.value;
          else
            prev.value = _pair.value;
        } else if (sortEntries) {
          const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
          if (i === -1)
            this.items.push(_pair);
          else
            this.items.splice(i, 0, _pair);
        } else {
          this.items.push(_pair);
        }
      }
      delete(key) {
        const it = findPair(this.items, key);
        if (!it)
          return false;
        const del = this.items.splice(this.items.indexOf(it), 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const it = findPair(this.items, key);
        const node = it?.value;
        return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? void 0;
      }
      has(key) {
        return !!findPair(this.items, key);
      }
      set(key, value) {
        this.add(new Pair.Pair(key, value), true);
      }
      /**
       * @param ctx - Conversion context, originally set in Document#toJS()
       * @param {Class} Type - If set, forces the returned collection type
       * @returns Instance of Type, Map, or Object
       */
      toJSON(_, ctx, Type) {
        const map = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const item of this.items)
          addPairToJSMap.addPairToJSMap(ctx, map, item);
        return map;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        for (const item of this.items) {
          if (!identity.isPair(item))
            throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
        }
        if (!ctx.allNullValues && this.hasAllNullValues(false))
          ctx = Object.assign({}, ctx, { allNullValues: true });
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "",
          flowChars: { start: "{", end: "}" },
          itemIndent: ctx.indent || "",
          onChompKeep,
          onComment
        });
      }
    };
    exports.YAMLMap = YAMLMap;
    exports.findPair = findPair;
  }
});

// node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS({
  "node_modules/yaml/dist/schema/common/map.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLMap = require_YAMLMap();
    var map = {
      collection: "map",
      default: true,
      nodeClass: YAMLMap.YAMLMap,
      tag: "tag:yaml.org,2002:map",
      resolve(map2, onError) {
        if (!identity.isMap(map2))
          onError("Expected a mapping for this tag");
        return map2;
      },
      createNode: (schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx)
    };
    exports.map = map;
  }
});

// node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLSeq.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyCollection = require_stringifyCollection();
    var Collection = require_Collection();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var toJS = require_toJS();
    var YAMLSeq = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:seq";
      }
      constructor(schema) {
        super(identity.SEQ, schema);
        this.items = [];
      }
      add(value) {
        this.items.push(value);
      }
      /**
       * Removes a value from the collection.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       *
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return false;
        const del = this.items.splice(idx, 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return void 0;
        const it = this.items[idx];
        return !keepScalar && identity.isScalar(it) ? it.value : it;
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       */
      has(key) {
        const idx = asItemIndex(key);
        return typeof idx === "number" && idx < this.items.length;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       *
       * If `key` does not contain a representation of an integer, this will throw.
       * It may be wrapped in a `Scalar`.
       */
      set(key, value) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          throw new Error(`Expected a valid index, not ${key}.`);
        const prev = this.items[idx];
        if (identity.isScalar(prev) && Scalar.isScalarValue(value))
          prev.value = value;
        else
          this.items[idx] = value;
      }
      toJSON(_, ctx) {
        const seq = [];
        if (ctx?.onCreate)
          ctx.onCreate(seq);
        let i = 0;
        for (const item of this.items)
          seq.push(toJS.toJS(item, String(i++), ctx));
        return seq;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "- ",
          flowChars: { start: "[", end: "]" },
          itemIndent: (ctx.indent || "") + "  ",
          onChompKeep,
          onComment
        });
      }
      static from(schema, obj, ctx) {
        const { replacer } = ctx;
        const seq = new this(schema);
        if (obj && Symbol.iterator in Object(obj)) {
          let i = 0;
          for (let it of obj) {
            if (typeof replacer === "function") {
              const key = obj instanceof Set ? it : String(i++);
              it = replacer.call(obj, key, it);
            }
            seq.items.push(createNode.createNode(it, void 0, ctx));
          }
        }
        return seq;
      }
    };
    function asItemIndex(key) {
      let idx = identity.isScalar(key) ? key.value : key;
      if (idx && typeof idx === "string")
        idx = Number(idx);
      return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
    }
    exports.YAMLSeq = YAMLSeq;
  }
});

// node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS({
  "node_modules/yaml/dist/schema/common/seq.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLSeq = require_YAMLSeq();
    var seq = {
      collection: "seq",
      default: true,
      nodeClass: YAMLSeq.YAMLSeq,
      tag: "tag:yaml.org,2002:seq",
      resolve(seq2, onError) {
        if (!identity.isSeq(seq2))
          onError("Expected a sequence for this tag");
        return seq2;
      },
      createNode: (schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx)
    };
    exports.seq = seq;
  }
});

// node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS({
  "node_modules/yaml/dist/schema/common/string.js"(exports) {
    "use strict";
    var stringifyString = require_stringifyString();
    var string = {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify(item, ctx, onComment, onChompKeep) {
        ctx = Object.assign({ actualString: true }, ctx);
        return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
      }
    };
    exports.string = string;
  }
});

// node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS({
  "node_modules/yaml/dist/schema/common/null.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var nullTag = {
      identify: (value) => value == null,
      createNode: () => new Scalar.Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^(?:~|[Nn]ull|NULL)?$/,
      resolve: () => new Scalar.Scalar(null),
      stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
    };
    exports.nullTag = nullTag;
  }
});

// node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS({
  "node_modules/yaml/dist/schema/core/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var boolTag = {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
      resolve: (str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"),
      stringify({ source, value }, ctx) {
        if (source && boolTag.test.test(source)) {
          const sv = source[0] === "t" || source[0] === "T";
          if (value === sv)
            return source;
        }
        return value ? ctx.options.trueStr : ctx.options.falseStr;
      }
    };
    exports.boolTag = boolTag;
  }
});

// node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyNumber.js"(exports) {
    "use strict";
    function stringifyNumber({ format, minFractionDigits, tag, value }) {
      if (typeof value === "bigint")
        return String(value);
      const num = typeof value === "number" ? value : Number(value);
      if (!isFinite(num))
        return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
      let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
      if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
        let i = n.indexOf(".");
        if (i < 0) {
          i = n.length;
          n += ".";
        }
        let d = minFractionDigits - (n.length - i - 1);
        while (d-- > 0)
          n += "0";
      }
      return n;
    }
    exports.stringifyNumber = stringifyNumber;
  }
});

// node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS({
  "node_modules/yaml/dist/schema/core/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float2 = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str));
        const dot = str.indexOf(".");
        if (dot !== -1 && str[str.length - 1] === "0")
          node.minFractionDigits = str.length - dot - 1;
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float2;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS({
  "node_modules/yaml/dist/schema/core/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value) && value >= 0)
        return prefix + value.toString(radix);
      return stringifyNumber.stringifyNumber(node);
    }
    var intOct = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^0o[0-7]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
      stringify: (node) => intStringify(node, 8, "0o")
    };
    var int2 = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^0x[0-9a-fA-F]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int2;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS({
  "node_modules/yaml/dist/schema/core/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float2 = require_float();
    var int2 = require_int();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.boolTag,
      int2.intOct,
      int2.int,
      int2.intHex,
      float2.floatNaN,
      float2.floatExp,
      float2.float
    ];
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS({
  "node_modules/yaml/dist/schema/json/schema.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var map = require_map();
    var seq = require_seq();
    function intIdentify(value) {
      return typeof value === "bigint" || Number.isInteger(value);
    }
    var stringifyJSON = ({ value }) => JSON.stringify(value);
    var jsonScalars = [
      {
        identify: (value) => typeof value === "string",
        default: true,
        tag: "tag:yaml.org,2002:str",
        resolve: (str) => str,
        stringify: stringifyJSON
      },
      {
        identify: (value) => value == null,
        createNode: () => new Scalar.Scalar(null),
        default: true,
        tag: "tag:yaml.org,2002:null",
        test: /^null$/,
        resolve: () => null,
        stringify: stringifyJSON
      },
      {
        identify: (value) => typeof value === "boolean",
        default: true,
        tag: "tag:yaml.org,2002:bool",
        test: /^true$|^false$/,
        resolve: (str) => str === "true",
        stringify: stringifyJSON
      },
      {
        identify: intIdentify,
        default: true,
        tag: "tag:yaml.org,2002:int",
        test: /^-?(?:0|[1-9][0-9]*)$/,
        resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
        stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
      },
      {
        identify: (value) => typeof value === "number",
        default: true,
        tag: "tag:yaml.org,2002:float",
        test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
        resolve: (str) => parseFloat(str),
        stringify: stringifyJSON
      }
    ];
    var jsonError = {
      default: true,
      tag: "",
      test: /^/,
      resolve(str, onError) {
        onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
        return str;
      }
    };
    var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports) {
    "use strict";
    var node_buffer = __require("buffer");
    var Scalar = require_Scalar();
    var stringifyString = require_stringifyString();
    var binary = {
      identify: (value) => value instanceof Uint8Array,
      // Buffer inherits from Uint8Array
      default: false,
      tag: "tag:yaml.org,2002:binary",
      /**
       * Returns a Buffer in node and an Uint8Array in browsers
       *
       * To use the resulting buffer as an image, you'll want to do something like:
       *
       *   const blob = new Blob([buffer], { type: 'image/jpeg' })
       *   document.querySelector('#photo').src = URL.createObjectURL(blob)
       */
      resolve(src, onError) {
        if (typeof node_buffer.Buffer === "function") {
          return node_buffer.Buffer.from(src, "base64");
        } else if (typeof atob === "function") {
          const str = atob(src.replace(/[\n\r]/g, ""));
          const buffer = new Uint8Array(str.length);
          for (let i = 0; i < str.length; ++i)
            buffer[i] = str.charCodeAt(i);
          return buffer;
        } else {
          onError("This environment does not support reading binary tags; either Buffer or atob is required");
          return src;
        }
      },
      stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
        if (!value)
          return "";
        const buf = value;
        let str;
        if (typeof node_buffer.Buffer === "function") {
          str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
        } else if (typeof btoa === "function") {
          let s = "";
          for (let i = 0; i < buf.length; ++i)
            s += String.fromCharCode(buf[i]);
          str = btoa(s);
        } else {
          throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
        }
        type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
        if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
          const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
          const n = Math.ceil(str.length / lineWidth);
          const lines = new Array(n);
          for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
            lines[i] = str.substr(o, lineWidth);
          }
          str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
        }
        return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
      }
    };
    exports.binary = binary;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLSeq = require_YAMLSeq();
    function resolvePairs(seq, onError) {
      if (identity.isSeq(seq)) {
        for (let i = 0; i < seq.items.length; ++i) {
          let item = seq.items[i];
          if (identity.isPair(item))
            continue;
          else if (identity.isMap(item)) {
            if (item.items.length > 1)
              onError("Each pair must have its own sequence indicator");
            const pair2 = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
            if (item.commentBefore)
              pair2.key.commentBefore = pair2.key.commentBefore ? `${item.commentBefore}
${pair2.key.commentBefore}` : item.commentBefore;
            if (item.comment) {
              const cn = pair2.value ?? pair2.key;
              cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
            }
            item = pair2;
          }
          seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
        }
      } else
        onError("Expected a sequence for this tag");
      return seq;
    }
    function createPairs(schema, iterable, ctx) {
      const { replacer } = ctx;
      const pairs2 = new YAMLSeq.YAMLSeq(schema);
      pairs2.tag = "tag:yaml.org,2002:pairs";
      let i = 0;
      if (iterable && Symbol.iterator in Object(iterable))
        for (let it of iterable) {
          if (typeof replacer === "function")
            it = replacer.call(iterable, String(i++), it);
          let key, value;
          if (Array.isArray(it)) {
            if (it.length === 2) {
              key = it[0];
              value = it[1];
            } else
              throw new TypeError(`Expected [key, value] tuple: ${it}`);
          } else if (it && it instanceof Object) {
            const keys = Object.keys(it);
            if (keys.length === 1) {
              key = keys[0];
              value = it[key];
            } else {
              throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
            }
          } else {
            key = it;
          }
          pairs2.items.push(Pair.createPair(key, value, ctx));
        }
      return pairs2;
    }
    var pairs = {
      collection: "seq",
      default: false,
      tag: "tag:yaml.org,2002:pairs",
      resolve: resolvePairs,
      createNode: createPairs
    };
    exports.createPairs = createPairs;
    exports.pairs = pairs;
    exports.resolvePairs = resolvePairs;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports) {
    "use strict";
    var identity = require_identity();
    var toJS = require_toJS();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var pairs = require_pairs();
    var YAMLOMap = class _YAMLOMap extends YAMLSeq.YAMLSeq {
      constructor() {
        super();
        this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
        this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
        this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
        this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
        this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
        this.tag = _YAMLOMap.tag;
      }
      /**
       * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
       * but TypeScript won't allow widening the signature of a child method.
       */
      toJSON(_, ctx) {
        if (!ctx)
          return super.toJSON(_);
        const map = /* @__PURE__ */ new Map();
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const pair2 of this.items) {
          let key, value;
          if (identity.isPair(pair2)) {
            key = toJS.toJS(pair2.key, "", ctx);
            value = toJS.toJS(pair2.value, key, ctx);
          } else {
            key = toJS.toJS(pair2, "", ctx);
          }
          if (map.has(key))
            throw new Error("Ordered maps must not include duplicate keys");
          map.set(key, value);
        }
        return map;
      }
      static from(schema, iterable, ctx) {
        const pairs$1 = pairs.createPairs(schema, iterable, ctx);
        const omap2 = new this();
        omap2.items = pairs$1.items;
        return omap2;
      }
    };
    YAMLOMap.tag = "tag:yaml.org,2002:omap";
    var omap = {
      collection: "seq",
      identify: (value) => value instanceof Map,
      nodeClass: YAMLOMap,
      default: false,
      tag: "tag:yaml.org,2002:omap",
      resolve(seq, onError) {
        const pairs$1 = pairs.resolvePairs(seq, onError);
        const seenKeys = [];
        for (const { key } of pairs$1.items) {
          if (identity.isScalar(key)) {
            if (seenKeys.includes(key.value)) {
              onError(`Ordered maps must not include duplicate keys: ${key.value}`);
            } else {
              seenKeys.push(key.value);
            }
          }
        }
        return Object.assign(new YAMLOMap(), pairs$1);
      },
      createNode: (schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx)
    };
    exports.YAMLOMap = YAMLOMap;
    exports.omap = omap;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function boolStringify({ value, source }, ctx) {
      const boolObj = value ? trueTag : falseTag;
      if (source && boolObj.test.test(source))
        return source;
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
    var trueTag = {
      identify: (value) => value === true,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
      resolve: () => new Scalar.Scalar(true),
      stringify: boolStringify
    };
    var falseTag = {
      identify: (value) => value === false,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
      resolve: () => new Scalar.Scalar(false),
      stringify: boolStringify
    };
    exports.falseTag = falseTag;
    exports.trueTag = trueTag;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str.replace(/_/g, "")),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float2 = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
        const dot = str.indexOf(".");
        if (dot !== -1) {
          const f = str.substring(dot + 1).replace(/_/g, "");
          if (f[f.length - 1] === "0")
            node.minFractionDigits = f.length;
        }
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float2;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    function intResolve(str, offset, radix, { intAsBigInt }) {
      const sign = str[0];
      if (sign === "-" || sign === "+")
        offset += 1;
      str = str.substring(offset).replace(/_/g, "");
      if (intAsBigInt) {
        switch (radix) {
          case 2:
            str = `0b${str}`;
            break;
          case 8:
            str = `0o${str}`;
            break;
          case 16:
            str = `0x${str}`;
            break;
        }
        const n2 = BigInt(str);
        return sign === "-" ? BigInt(-1) * n2 : n2;
      }
      const n = parseInt(str, radix);
      return sign === "-" ? -1 * n : n;
    }
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value)) {
        const str = value.toString(radix);
        return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
      }
      return stringifyNumber.stringifyNumber(node);
    }
    var intBin = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "BIN",
      test: /^[-+]?0b[0-1_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
      stringify: (node) => intStringify(node, 2, "0b")
    };
    var intOct = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^[-+]?0[0-7_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
      stringify: (node) => intStringify(node, 8, "0")
    };
    var int2 = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9][0-9_]*$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^[-+]?0x[0-9a-fA-F_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int2;
    exports.intBin = intBin;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSet = class _YAMLSet extends YAMLMap.YAMLMap {
      constructor(schema) {
        super(schema);
        this.tag = _YAMLSet.tag;
      }
      add(key) {
        let pair2;
        if (identity.isPair(key))
          pair2 = key;
        else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
          pair2 = new Pair.Pair(key.key, null);
        else
          pair2 = new Pair.Pair(key, null);
        const prev = YAMLMap.findPair(this.items, pair2.key);
        if (!prev)
          this.items.push(pair2);
      }
      /**
       * If `keepPair` is `true`, returns the Pair matching `key`.
       * Otherwise, returns the value of that Pair's key.
       */
      get(key, keepPair) {
        const pair2 = YAMLMap.findPair(this.items, key);
        return !keepPair && identity.isPair(pair2) ? identity.isScalar(pair2.key) ? pair2.key.value : pair2.key : pair2;
      }
      set(key, value) {
        if (typeof value !== "boolean")
          throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
        const prev = YAMLMap.findPair(this.items, key);
        if (prev && !value) {
          this.items.splice(this.items.indexOf(prev), 1);
        } else if (!prev && value) {
          this.items.push(new Pair.Pair(key));
        }
      }
      toJSON(_, ctx) {
        return super.toJSON(_, ctx, Set);
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        if (this.hasAllNullValues(true))
          return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
        else
          throw new Error("Set items must all have null values");
      }
      static from(schema, iterable, ctx) {
        const { replacer } = ctx;
        const set2 = new this(schema);
        if (iterable && Symbol.iterator in Object(iterable))
          for (let value of iterable) {
            if (typeof replacer === "function")
              value = replacer.call(iterable, value, value);
            set2.items.push(Pair.createPair(value, null, ctx));
          }
        return set2;
      }
    };
    YAMLSet.tag = "tag:yaml.org,2002:set";
    var set = {
      collection: "map",
      identify: (value) => value instanceof Set,
      nodeClass: YAMLSet,
      default: false,
      tag: "tag:yaml.org,2002:set",
      createNode: (schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx),
      resolve(map, onError) {
        if (identity.isMap(map)) {
          if (map.hasAllNullValues(true))
            return Object.assign(new YAMLSet(), map);
          else
            onError("Set items must all have null values");
        } else
          onError("Expected a mapping for this tag");
        return map;
      }
    };
    exports.YAMLSet = YAMLSet;
    exports.set = set;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    function parseSexagesimal(str, asBigInt) {
      const sign = str[0];
      const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
      const num = (n) => asBigInt ? BigInt(n) : Number(n);
      const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
      return sign === "-" ? num(-1) * res : res;
    }
    function stringifySexagesimal(node) {
      let { value } = node;
      let num = (n) => n;
      if (typeof value === "bigint")
        num = (n) => BigInt(n);
      else if (isNaN(value) || !isFinite(value))
        return stringifyNumber.stringifyNumber(node);
      let sign = "";
      if (value < 0) {
        sign = "-";
        value *= num(-1);
      }
      const _60 = num(60);
      const parts = [value % _60];
      if (value < 60) {
        parts.unshift(0);
      } else {
        value = (value - parts[0]) / _60;
        parts.unshift(value % _60);
        if (value >= 60) {
          value = (value - parts[0]) / _60;
          parts.unshift(value);
        }
      }
      return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
    }
    var intTime = {
      identify: (value) => typeof value === "bigint" || Number.isInteger(value),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
      resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
      stringify: stringifySexagesimal
    };
    var floatTime = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
      resolve: (str) => parseSexagesimal(str, false),
      stringify: stringifySexagesimal
    };
    var timestamp = {
      identify: (value) => value instanceof Date,
      default: true,
      tag: "tag:yaml.org,2002:timestamp",
      // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
      // may be omitted altogether, resulting in a date format. In such a case, the time part is
      // assumed to be 00:00:00Z (start of day, UTC).
      test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
      resolve(str) {
        const match = str.match(timestamp.test);
        if (!match)
          throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
        const [, year, month, day, hour, minute, second] = match.map(Number);
        const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
        let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
        const tz = match[8];
        if (tz && tz !== "Z") {
          let d = parseSexagesimal(tz, false);
          if (Math.abs(d) < 30)
            d *= 60;
          date -= 6e4 * d;
        }
        return new Date(date);
      },
      stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
    };
    exports.floatTime = floatTime;
    exports.intTime = intTime;
    exports.timestamp = timestamp;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var binary = require_binary();
    var bool = require_bool2();
    var float2 = require_float2();
    var int2 = require_int2();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var set = require_set();
    var timestamp = require_timestamp();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool.trueTag,
      bool.falseTag,
      int2.intBin,
      int2.intOct,
      int2.int,
      int2.intHex,
      float2.floatNaN,
      float2.floatExp,
      float2.float,
      binary.binary,
      merge.merge,
      omap.omap,
      pairs.pairs,
      set.set,
      timestamp.intTime,
      timestamp.floatTime,
      timestamp.timestamp
    ];
    exports.schema = schema;
  }
});

// node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS({
  "node_modules/yaml/dist/schema/tags.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool = require_bool();
    var float2 = require_float();
    var int2 = require_int();
    var schema = require_schema();
    var schema$1 = require_schema2();
    var binary = require_binary();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var schema$2 = require_schema3();
    var set = require_set();
    var timestamp = require_timestamp();
    var schemas = /* @__PURE__ */ new Map([
      ["core", schema.schema],
      ["failsafe", [map.map, seq.seq, string.string]],
      ["json", schema$1.schema],
      ["yaml11", schema$2.schema],
      ["yaml-1.1", schema$2.schema]
    ]);
    var tagsByName = {
      binary: binary.binary,
      bool: bool.boolTag,
      float: float2.float,
      floatExp: float2.floatExp,
      floatNaN: float2.floatNaN,
      floatTime: timestamp.floatTime,
      int: int2.int,
      intHex: int2.intHex,
      intOct: int2.intOct,
      intTime: timestamp.intTime,
      map: map.map,
      merge: merge.merge,
      null: _null.nullTag,
      omap: omap.omap,
      pairs: pairs.pairs,
      seq: seq.seq,
      set: set.set,
      timestamp: timestamp.timestamp
    };
    var coreKnownTags = {
      "tag:yaml.org,2002:binary": binary.binary,
      "tag:yaml.org,2002:merge": merge.merge,
      "tag:yaml.org,2002:omap": omap.omap,
      "tag:yaml.org,2002:pairs": pairs.pairs,
      "tag:yaml.org,2002:set": set.set,
      "tag:yaml.org,2002:timestamp": timestamp.timestamp
    };
    function getTags(customTags, schemaName, addMergeTag) {
      const schemaTags = schemas.get(schemaName);
      if (schemaTags && !customTags) {
        return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
      }
      let tags = schemaTags;
      if (!tags) {
        if (Array.isArray(customTags))
          tags = [];
        else {
          const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
        }
      }
      if (Array.isArray(customTags)) {
        for (const tag of customTags)
          tags = tags.concat(tag);
      } else if (typeof customTags === "function") {
        tags = customTags(tags.slice());
      }
      if (addMergeTag)
        tags = tags.concat(merge.merge);
      return tags.reduce((tags2, tag) => {
        const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
        if (!tagObj) {
          const tagName = JSON.stringify(tag);
          const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
        }
        if (!tags2.includes(tagObj))
          tags2.push(tagObj);
        return tags2;
      }, []);
    }
    exports.coreKnownTags = coreKnownTags;
    exports.getTags = getTags;
  }
});

// node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS({
  "node_modules/yaml/dist/schema/Schema.js"(exports) {
    "use strict";
    var identity = require_identity();
    var map = require_map();
    var seq = require_seq();
    var string = require_string();
    var tags = require_tags();
    var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    var Schema = class _Schema {
      constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
        this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
        this.name = typeof schema === "string" && schema || "core";
        this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
        this.tags = tags.getTags(customTags, this.name, merge);
        this.toStringOptions = toStringDefaults ?? null;
        Object.defineProperty(this, identity.MAP, { value: map.map });
        Object.defineProperty(this, identity.SCALAR, { value: string.string });
        Object.defineProperty(this, identity.SEQ, { value: seq.seq });
        this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
      }
      clone() {
        const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
        copy.tags = this.tags.slice();
        return copy;
      }
    };
    exports.Schema = Schema;
  }
});

// node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyDocument.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyDocument(doc, options) {
      const lines = [];
      let hasDirectives = options.directives === true;
      if (options.directives !== false && doc.directives) {
        const dir = doc.directives.toString(doc);
        if (dir) {
          lines.push(dir);
          hasDirectives = true;
        } else if (doc.directives.docStart)
          hasDirectives = true;
      }
      if (hasDirectives)
        lines.push("---");
      const ctx = stringify.createStringifyContext(doc, options);
      const { commentString } = ctx.options;
      if (doc.commentBefore) {
        if (lines.length !== 1)
          lines.unshift("");
        const cs = commentString(doc.commentBefore);
        lines.unshift(stringifyComment.indentComment(cs, ""));
      }
      let chompKeep = false;
      let contentComment = null;
      if (doc.contents) {
        if (identity.isNode(doc.contents)) {
          if (doc.contents.spaceBefore && hasDirectives)
            lines.push("");
          if (doc.contents.commentBefore) {
            const cs = commentString(doc.contents.commentBefore);
            lines.push(stringifyComment.indentComment(cs, ""));
          }
          ctx.forceBlockIndent = !!doc.comment;
          contentComment = doc.contents.comment;
        }
        const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
        let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
        if (contentComment)
          body += stringifyComment.lineComment(body, "", commentString(contentComment));
        if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
          lines[lines.length - 1] = `--- ${body}`;
        } else
          lines.push(body);
      } else {
        lines.push(stringify.stringify(doc.contents, ctx));
      }
      if (doc.directives?.docEnd) {
        if (doc.comment) {
          const cs = commentString(doc.comment);
          if (cs.includes("\n")) {
            lines.push("...");
            lines.push(stringifyComment.indentComment(cs, ""));
          } else {
            lines.push(`... ${cs}`);
          }
        } else {
          lines.push("...");
        }
      } else {
        let dc = doc.comment;
        if (dc && chompKeep)
          dc = dc.replace(/^\n+/, "");
        if (dc) {
          if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
            lines.push("");
          lines.push(stringifyComment.indentComment(commentString(dc), ""));
        }
      }
      return lines.join("\n") + "\n";
    }
    exports.stringifyDocument = stringifyDocument;
  }
});

// node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS({
  "node_modules/yaml/dist/doc/Document.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var toJS = require_toJS();
    var Schema = require_Schema();
    var stringifyDocument = require_stringifyDocument();
    var anchors = require_anchors();
    var applyReviver = require_applyReviver();
    var createNode = require_createNode();
    var directives = require_directives();
    var Document = class _Document {
      constructor(value, replacer, options) {
        this.commentBefore = null;
        this.comment = null;
        this.errors = [];
        this.warnings = [];
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
        let _replacer = null;
        if (typeof replacer === "function" || Array.isArray(replacer)) {
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const opt = Object.assign({
          intAsBigInt: false,
          keepSourceTokens: false,
          logLevel: "warn",
          prettyErrors: true,
          strict: true,
          stringKeys: false,
          uniqueKeys: true,
          version: "1.2"
        }, options);
        this.options = opt;
        let { version } = opt;
        if (options?._directives) {
          this.directives = options._directives.atDocument();
          if (this.directives.yaml.explicit)
            version = this.directives.yaml.version;
        } else
          this.directives = new directives.Directives({ version });
        this.setSchema(version, options);
        this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
      }
      /**
       * Create a deep copy of this Document and its contents.
       *
       * Custom Node values that inherit from `Object` still refer to their original instances.
       */
      clone() {
        const copy = Object.create(_Document.prototype, {
          [identity.NODE_TYPE]: { value: identity.DOC }
        });
        copy.commentBefore = this.commentBefore;
        copy.comment = this.comment;
        copy.errors = this.errors.slice();
        copy.warnings = this.warnings.slice();
        copy.options = Object.assign({}, this.options);
        if (this.directives)
          copy.directives = this.directives.clone();
        copy.schema = this.schema.clone();
        copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** Adds a value to the document. */
      add(value) {
        if (assertCollection(this.contents))
          this.contents.add(value);
      }
      /** Adds a value to the document. */
      addIn(path4, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path4, value);
      }
      /**
       * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
       *
       * If `node` already has an anchor, `name` is ignored.
       * Otherwise, the `node.anchor` value will be set to `name`,
       * or if an anchor with that name is already present in the document,
       * `name` will be used as a prefix for a new unique anchor.
       * If `name` is undefined, the generated anchor will use 'a' as a prefix.
       */
      createAlias(node, name) {
        if (!node.anchor) {
          const prev = anchors.anchorNames(this);
          node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
        }
        return new Alias.Alias(node.anchor);
      }
      createNode(value, replacer, options) {
        let _replacer = void 0;
        if (typeof replacer === "function") {
          value = replacer.call({ "": value }, "", value);
          _replacer = replacer;
        } else if (Array.isArray(replacer)) {
          const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
          const asStr = replacer.filter(keyToStr).map(String);
          if (asStr.length > 0)
            replacer = replacer.concat(asStr);
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
        const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(
          this,
          // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          anchorPrefix || "a"
        );
        const ctx = {
          aliasDuplicateObjects: aliasDuplicateObjects ?? true,
          keepUndefined: keepUndefined ?? false,
          onAnchor,
          onTagObj,
          replacer: _replacer,
          schema: this.schema,
          sourceObjects
        };
        const node = createNode.createNode(value, tag, ctx);
        if (flow && identity.isCollection(node))
          node.flow = true;
        setAnchors();
        return node;
      }
      /**
       * Convert a key and a value into a `Pair` using the current schema,
       * recursively wrapping all values as `Scalar` or `Collection` nodes.
       */
      createPair(key, value, options = {}) {
        const k2 = this.createNode(key, null, options);
        const v = this.createNode(value, null, options);
        return new Pair.Pair(k2, v);
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        return assertCollection(this.contents) ? this.contents.delete(key) : false;
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path4) {
        if (Collection.isEmptyPath(path4)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path4) : false;
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      get(key, keepScalar) {
        return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
      }
      /**
       * Returns item at `path`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path4, keepScalar) {
        if (Collection.isEmptyPath(path4))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path4, keepScalar) : void 0;
      }
      /**
       * Checks if the document includes a value with the key `key`.
       */
      has(key) {
        return identity.isCollection(this.contents) ? this.contents.has(key) : false;
      }
      /**
       * Checks if the document includes a value at `path`.
       */
      hasIn(path4) {
        if (Collection.isEmptyPath(path4))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path4) : false;
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      set(key, value) {
        if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, [key], value);
        } else if (assertCollection(this.contents)) {
          this.contents.set(key, value);
        }
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path4, value) {
        if (Collection.isEmptyPath(path4)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path4), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path4, value);
        }
      }
      /**
       * Change the YAML version and schema used by the document.
       * A `null` version disables support for directives, explicit tags, anchors, and aliases.
       * It also requires the `schema` option to be given as a `Schema` instance value.
       *
       * Overrides all previously set schema options.
       */
      setSchema(version, options = {}) {
        if (typeof version === "number")
          version = String(version);
        let opt;
        switch (version) {
          case "1.1":
            if (this.directives)
              this.directives.yaml.version = "1.1";
            else
              this.directives = new directives.Directives({ version: "1.1" });
            opt = { resolveKnownTags: false, schema: "yaml-1.1" };
            break;
          case "1.2":
          case "next":
            if (this.directives)
              this.directives.yaml.version = version;
            else
              this.directives = new directives.Directives({ version });
            opt = { resolveKnownTags: true, schema: "core" };
            break;
          case null:
            if (this.directives)
              delete this.directives;
            opt = null;
            break;
          default: {
            const sv = JSON.stringify(version);
            throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
          }
        }
        if (options.schema instanceof Object)
          this.schema = options.schema;
        else if (opt)
          this.schema = new Schema.Schema(Object.assign(opt, options));
        else
          throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
      }
      // json & jsonArg are only used from toJSON()
      toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc: this,
          keep: !json,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
        if (typeof onAnchor === "function")
          for (const { count: count3, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count3);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
      /**
       * A JSON representation of the document `contents`.
       *
       * @param jsonArg Used by `JSON.stringify` to indicate the array index or
       *   property name.
       */
      toJSON(jsonArg, onAnchor) {
        return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
      }
      /** A YAML representation of the document. */
      toString(options = {}) {
        if (this.errors.length > 0)
          throw new Error("Document with errors cannot be stringified");
        if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
          const s = JSON.stringify(options.indent);
          throw new Error(`"indent" option must be a positive integer, not ${s}`);
        }
        return stringifyDocument.stringifyDocument(this, options);
      }
    };
    function assertCollection(contents) {
      if (identity.isCollection(contents))
        return true;
      throw new Error("Expected a YAML collection as document contents");
    }
    exports.Document = Document;
  }
});

// node_modules/yaml/dist/errors.js
var require_errors = __commonJS({
  "node_modules/yaml/dist/errors.js"(exports) {
    "use strict";
    var YAMLError = class extends Error {
      constructor(name, pos, code, message) {
        super();
        this.name = name;
        this.code = code;
        this.message = message;
        this.pos = pos;
      }
    };
    var YAMLParseError = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLParseError", pos, code, message);
      }
    };
    var YAMLWarning = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLWarning", pos, code, message);
      }
    };
    var prettifyError = (src, lc) => (error) => {
      if (error.pos[0] === -1)
        return;
      error.linePos = error.pos.map((pos) => lc.linePos(pos));
      const { line, col } = error.linePos[0];
      error.message += ` at line ${line}, column ${col}`;
      let ci = col - 1;
      let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
      if (ci >= 60 && lineStr.length > 80) {
        const trimStart = Math.min(ci - 39, lineStr.length - 79);
        lineStr = "\u2026" + lineStr.substring(trimStart);
        ci -= trimStart - 1;
      }
      if (lineStr.length > 80)
        lineStr = lineStr.substring(0, 79) + "\u2026";
      if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
        let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
        if (prev.length > 80)
          prev = prev.substring(0, 79) + "\u2026\n";
        lineStr = prev + lineStr;
      }
      if (/[^ ]/.test(lineStr)) {
        let count3 = 1;
        const end = error.linePos[1];
        if (end?.line === line && end.col > col) {
          count3 = Math.max(1, Math.min(end.col - col, 80 - ci));
        }
        const pointer = " ".repeat(ci) + "^".repeat(count3);
        error.message += `:

${lineStr}
${pointer}
`;
      }
    };
    exports.YAMLError = YAMLError;
    exports.YAMLParseError = YAMLParseError;
    exports.YAMLWarning = YAMLWarning;
    exports.prettifyError = prettifyError;
  }
});

// node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS({
  "node_modules/yaml/dist/compose/resolve-props.js"(exports) {
    "use strict";
    function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
      let spaceBefore = false;
      let atNewline = startOnNewline;
      let hasSpace = startOnNewline;
      let comment = "";
      let commentSep = "";
      let hasNewline = false;
      let reqSpace = false;
      let tab = null;
      let anchor = null;
      let tag = null;
      let newlineAfterProp = null;
      let comma = null;
      let found = null;
      let start = null;
      for (const token of tokens) {
        if (reqSpace) {
          if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
            onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
          reqSpace = false;
        }
        if (tab) {
          if (atNewline && token.type !== "comment" && token.type !== "newline") {
            onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
          }
          tab = null;
        }
        switch (token.type) {
          case "space":
            if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
              tab = token;
            }
            hasSpace = true;
            break;
          case "comment": {
            if (!hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = token.source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += commentSep + cb;
            commentSep = "";
            atNewline = false;
            break;
          }
          case "newline":
            if (atNewline) {
              if (comment)
                comment += token.source;
              else if (!found || indicator !== "seq-item-ind")
                spaceBefore = true;
            } else
              commentSep += token.source;
            atNewline = true;
            hasNewline = true;
            if (anchor || tag)
              newlineAfterProp = token;
            hasSpace = true;
            break;
          case "anchor":
            if (anchor)
              onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
            if (token.source.endsWith(":"))
              onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
            anchor = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          case "tag": {
            if (tag)
              onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
            tag = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          }
          case indicator:
            if (anchor || tag)
              onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
            if (found)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
            found = token;
            atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
            hasSpace = false;
            break;
          case "comma":
            if (flow) {
              if (comma)
                onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
              comma = token;
              atNewline = false;
              hasSpace = false;
              break;
            }
          // else fallthrough
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
            atNewline = false;
            hasSpace = false;
        }
      }
      const last = tokens[tokens.length - 1];
      const end = last ? last.offset + last.source.length : offset;
      if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
        onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      }
      if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      return {
        comma,
        found,
        spaceBefore,
        comment,
        hasNewline,
        anchor,
        tag,
        newlineAfterProp,
        end,
        start: start ?? end
      };
    }
    exports.resolveProps = resolveProps;
  }
});

// node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS({
  "node_modules/yaml/dist/compose/util-contains-newline.js"(exports) {
    "use strict";
    function containsNewline(key) {
      if (!key)
        return null;
      switch (key.type) {
        case "alias":
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          if (key.source.includes("\n"))
            return true;
          if (key.end) {
            for (const st of key.end)
              if (st.type === "newline")
                return true;
          }
          return false;
        case "flow-collection":
          for (const it of key.items) {
            for (const st of it.start)
              if (st.type === "newline")
                return true;
            if (it.sep) {
              for (const st of it.sep)
                if (st.type === "newline")
                  return true;
            }
            if (containsNewline(it.key) || containsNewline(it.value))
              return true;
          }
          return false;
        default:
          return true;
      }
    }
    exports.containsNewline = containsNewline;
  }
});

// node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS({
  "node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports) {
    "use strict";
    var utilContainsNewline = require_util_contains_newline();
    function flowIndentCheck(indent, fc, onError) {
      if (fc?.type === "flow-collection") {
        const end = fc.end[0];
        if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
          const msg = "Flow end indicator should be more indented than parent";
          onError(end, "BAD_INDENT", msg, true);
        }
      }
    }
    exports.flowIndentCheck = flowIndentCheck;
  }
});

// node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS({
  "node_modules/yaml/dist/compose/util-map-includes.js"(exports) {
    "use strict";
    var identity = require_identity();
    function mapIncludes(ctx, items, search) {
      const { uniqueKeys } = ctx.options;
      if (uniqueKeys === false)
        return false;
      const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
      return items.some((pair2) => isEqual(pair2.key, search));
    }
    exports.mapIncludes = mapIncludes;
  }
});

// node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-map.js"(exports) {
    "use strict";
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    var utilMapIncludes = require_util_map_includes();
    var startColMsg = "All mapping items must start at the same column";
    function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
      const map = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      let offset = bm.offset;
      let commentEnd = null;
      for (const collItem of bm.items) {
        const { start, key, sep, value } = collItem;
        const keyProps = resolveProps.resolveProps(start, {
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
          offset,
          onError,
          parentIndent: bm.indent,
          startOnNewline: true
        });
        const implicitKey = !keyProps.found;
        if (implicitKey) {
          if (key) {
            if (key.type === "block-seq")
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
            else if ("indent" in key && key.indent !== bm.indent)
              onError(offset, "BAD_INDENT", startColMsg);
          }
          if (!keyProps.anchor && !keyProps.tag && !sep) {
            commentEnd = keyProps.end;
            if (keyProps.comment) {
              if (map.comment)
                map.comment += "\n" + keyProps.comment;
              else
                map.comment = keyProps.comment;
            }
            continue;
          }
          if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
            onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
          }
        } else if (keyProps.found?.indent !== bm.indent) {
          onError(offset, "BAD_INDENT", startColMsg);
        }
        ctx.atKey = true;
        const keyStart = keyProps.end;
        const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
        ctx.atKey = false;
        if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        const valueProps = resolveProps.resolveProps(sep ?? [], {
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: bm.indent,
          startOnNewline: !key || key.type === "block-scalar"
        });
        offset = valueProps.end;
        if (valueProps.found) {
          if (implicitKey) {
            if (value?.type === "block-map" && !valueProps.hasNewline)
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
            if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
              onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep, null, valueProps, onError);
          if (ctx.schema.compat)
            utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
          offset = valueNode.range[2];
          const pair2 = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair2.srcToken = collItem;
          map.items.push(pair2);
        } else {
          if (implicitKey)
            onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
          if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair2 = new Pair.Pair(keyNode);
          if (ctx.options.keepSourceTokens)
            pair2.srcToken = collItem;
          map.items.push(pair2);
        }
      }
      if (commentEnd && commentEnd < offset)
        onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
      map.range = [bm.offset, offset, commentEnd ?? offset];
      return map;
    }
    exports.resolveBlockMap = resolveBlockMap;
  }
});

// node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-seq.js"(exports) {
    "use strict";
    var YAMLSeq = require_YAMLSeq();
    var resolveProps = require_resolve_props();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
      const seq = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = bs.offset;
      let commentEnd = null;
      for (const { start, value } of bs.items) {
        const props = resolveProps.resolveProps(start, {
          indicator: "seq-item-ind",
          next: value,
          offset,
          onError,
          parentIndent: bs.indent,
          startOnNewline: true
        });
        if (!props.found) {
          if (props.anchor || props.tag || value) {
            if (value?.type === "block-seq")
              onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
            else
              onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
          } else {
            commentEnd = props.end;
            if (props.comment)
              seq.comment = props.comment;
            continue;
          }
        }
        const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
        offset = node.range[2];
        seq.items.push(node);
      }
      seq.range = [bs.offset, offset, commentEnd ?? offset];
      return seq;
    }
    exports.resolveBlockSeq = resolveBlockSeq;
  }
});

// node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS({
  "node_modules/yaml/dist/compose/resolve-end.js"(exports) {
    "use strict";
    function resolveEnd(end, offset, reqSpace, onError) {
      let comment = "";
      if (end) {
        let hasSpace = false;
        let sep = "";
        for (const token of end) {
          const { source, type } = token;
          switch (type) {
            case "space":
              hasSpace = true;
              break;
            case "comment": {
              if (reqSpace && !hasSpace)
                onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
              const cb = source.substring(1) || " ";
              if (!comment)
                comment = cb;
              else
                comment += sep + cb;
              sep = "";
              break;
            }
            case "newline":
              if (comment)
                sep += source;
              hasSpace = true;
              break;
            default:
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
          }
          offset += source.length;
        }
      }
      return { comment, offset };
    }
    exports.resolveEnd = resolveEnd;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilMapIncludes = require_util_map_includes();
    var blockMsg = "Block collections are not allowed within flow collections";
    var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
    function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
      const isMap = fc.start.source === "{";
      const fcName = isMap ? "flow map" : "flow sequence";
      const NodeClass = tag?.nodeClass ?? (isMap ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
      const coll = new NodeClass(ctx.schema);
      coll.flow = true;
      const atRoot = ctx.atRoot;
      if (atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = fc.offset + fc.start.source.length;
      for (let i = 0; i < fc.items.length; ++i) {
        const collItem = fc.items[i];
        const { start, key, sep, value } = collItem;
        const props = resolveProps.resolveProps(start, {
          flow: fcName,
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
          offset,
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (!props.found) {
          if (!props.anchor && !props.tag && !sep && !value) {
            if (i === 0 && props.comma)
              onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
            else if (i < fc.items.length - 1)
              onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
            if (props.comment) {
              if (coll.comment)
                coll.comment += "\n" + props.comment;
              else
                coll.comment = props.comment;
            }
            offset = props.end;
            continue;
          }
          if (!isMap && ctx.options.strict && utilContainsNewline.containsNewline(key))
            onError(
              key,
              // checked by containsNewline()
              "MULTILINE_IMPLICIT_KEY",
              "Implicit keys of flow sequence pairs need to be on a single line"
            );
        }
        if (i === 0) {
          if (props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        } else {
          if (!props.comma)
            onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
          if (props.comment) {
            let prevItemComment = "";
            loop: for (const st of start) {
              switch (st.type) {
                case "comma":
                case "space":
                  break;
                case "comment":
                  prevItemComment = st.source.substring(1);
                  break loop;
                default:
                  break loop;
              }
            }
            if (prevItemComment) {
              let prev = coll.items[coll.items.length - 1];
              if (identity.isPair(prev))
                prev = prev.value ?? prev.key;
              if (prev.comment)
                prev.comment += "\n" + prevItemComment;
              else
                prev.comment = prevItemComment;
              props.comment = props.comment.substring(prevItemComment.length + 1);
            }
          }
        }
        if (!isMap && !sep && !props.found) {
          const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep, null, props, onError);
          coll.items.push(valueNode);
          offset = valueNode.range[2];
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else {
          ctx.atKey = true;
          const keyStart = props.end;
          const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
          if (isBlock(key))
            onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
          ctx.atKey = false;
          const valueProps = resolveProps.resolveProps(sep ?? [], {
            flow: fcName,
            indicator: "map-value-ind",
            next: value,
            offset: keyNode.range[2],
            onError,
            parentIndent: fc.indent,
            startOnNewline: false
          });
          if (valueProps.found) {
            if (!isMap && !props.found && ctx.options.strict) {
              if (sep)
                for (const st of sep) {
                  if (st === valueProps.found)
                    break;
                  if (st.type === "newline") {
                    onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                    break;
                  }
                }
              if (props.start < valueProps.found.offset - 1024)
                onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
            }
          } else if (value) {
            if ("source" in value && value.source?.[0] === ":")
              onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
            else
              onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep, null, valueProps, onError) : null;
          if (valueNode) {
            if (isBlock(value))
              onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
          } else if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair2 = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair2.srcToken = collItem;
          if (isMap) {
            const map = coll;
            if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
              onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
            map.items.push(pair2);
          } else {
            const map = new YAMLMap.YAMLMap(ctx.schema);
            map.flow = true;
            map.items.push(pair2);
            const endRange = (valueNode ?? keyNode).range;
            map.range = [keyNode.range[0], endRange[1], endRange[2]];
            coll.items.push(map);
          }
          offset = valueNode ? valueNode.range[2] : valueProps.end;
        }
      }
      const expectedEnd = isMap ? "}" : "]";
      const [ce, ...ee] = fc.end;
      let cePos = offset;
      if (ce?.source === expectedEnd)
        cePos = ce.offset + ce.source.length;
      else {
        const name = fcName[0].toUpperCase() + fcName.substring(1);
        const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
        onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
        if (ce && ce.source.length !== 1)
          ee.unshift(ce);
      }
      if (ee.length > 0) {
        const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
        if (end.comment) {
          if (coll.comment)
            coll.comment += "\n" + end.comment;
          else
            coll.comment = end.comment;
        }
        coll.range = [fc.offset, cePos, end.offset];
      } else {
        coll.range = [fc.offset, cePos, cePos];
      }
      return coll;
    }
    exports.resolveFlowCollection = resolveFlowCollection;
  }
});

// node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS({
  "node_modules/yaml/dist/compose/compose-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveBlockMap = require_resolve_block_map();
    var resolveBlockSeq = require_resolve_block_seq();
    var resolveFlowCollection = require_resolve_flow_collection();
    function resolveCollection(CN, ctx, token, onError, tagName, tag) {
      const coll = token.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token, onError, tag);
      const Coll = coll.constructor;
      if (tagName === "!" || tagName === Coll.tagName) {
        coll.tag = Coll.tagName;
        return coll;
      }
      if (tagName)
        coll.tag = tagName;
      return coll;
    }
    function composeCollection(CN, ctx, token, props, onError) {
      const tagToken = props.tag;
      const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
      if (token.type === "block-seq") {
        const { anchor, newlineAfterProp: nl } = props;
        const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
        if (lastProp && (!nl || nl.offset < lastProp.offset)) {
          const message = "Missing newline after block sequence props";
          onError(lastProp, "MISSING_CHAR", message);
        }
      }
      const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
      if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
        return resolveCollection(CN, ctx, token, onError, tagName);
      }
      let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
      if (!tag) {
        const kt = ctx.schema.knownTags[tagName];
        if (kt?.collection === expType) {
          ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
          tag = kt;
        } else {
          if (kt) {
            onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
          } else {
            onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
          }
          return resolveCollection(CN, ctx, token, onError, tagName);
        }
      }
      const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
      const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
      const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
      node.range = coll.range;
      node.tag = tagName;
      if (tag?.format)
        node.format = tag.format;
      return node;
    }
    exports.composeCollection = composeCollection;
  }
});

// node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function resolveBlockScalar(ctx, scalar, onError) {
      const start = scalar.offset;
      const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
      if (!header)
        return { value: "", type: null, comment: "", range: [start, start, start] };
      const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
      const lines = scalar.source ? splitLines(scalar.source) : [];
      let chompStart = lines.length;
      for (let i = lines.length - 1; i >= 0; --i) {
        const content = lines[i][1];
        if (content === "" || content === "\r")
          chompStart = i;
        else
          break;
      }
      if (chompStart === 0) {
        const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
        let end2 = start + header.length;
        if (scalar.source)
          end2 += scalar.source.length;
        return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
      }
      let trimIndent = scalar.indent + header.indent;
      let offset = scalar.offset + header.length;
      let contentStart = 0;
      for (let i = 0; i < chompStart; ++i) {
        const [indent, content] = lines[i];
        if (content === "" || content === "\r") {
          if (header.indent === 0 && indent.length > trimIndent)
            trimIndent = indent.length;
        } else {
          if (indent.length < trimIndent) {
            const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
            onError(offset + indent.length, "MISSING_CHAR", message);
          }
          if (header.indent === 0)
            trimIndent = indent.length;
          contentStart = i;
          if (trimIndent === 0 && !ctx.atRoot) {
            const message = "Block scalar values in collections must be indented";
            onError(offset, "BAD_INDENT", message);
          }
          break;
        }
        offset += indent.length + content.length + 1;
      }
      for (let i = lines.length - 1; i >= chompStart; --i) {
        if (lines[i][0].length > trimIndent)
          chompStart = i + 1;
      }
      let value = "";
      let sep = "";
      let prevMoreIndented = false;
      for (let i = 0; i < contentStart; ++i)
        value += lines[i][0].slice(trimIndent) + "\n";
      for (let i = contentStart; i < chompStart; ++i) {
        let [indent, content] = lines[i];
        offset += indent.length + content.length + 1;
        const crlf = content[content.length - 1] === "\r";
        if (crlf)
          content = content.slice(0, -1);
        if (content && indent.length < trimIndent) {
          const src = header.indent ? "explicit indentation indicator" : "first line";
          const message = `Block scalar lines must not be less indented than their ${src}`;
          onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
          indent = "";
        }
        if (type === Scalar.Scalar.BLOCK_LITERAL) {
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
        } else if (indent.length > trimIndent || content[0] === "	") {
          if (sep === " ")
            sep = "\n";
          else if (!prevMoreIndented && sep === "\n")
            sep = "\n\n";
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
          prevMoreIndented = true;
        } else if (content === "") {
          if (sep === "\n")
            value += "\n";
          else
            sep = "\n";
        } else {
          value += sep + content;
          sep = " ";
          prevMoreIndented = false;
        }
      }
      switch (header.chomp) {
        case "-":
          break;
        case "+":
          for (let i = chompStart; i < lines.length; ++i)
            value += "\n" + lines[i][0].slice(trimIndent);
          if (value[value.length - 1] !== "\n")
            value += "\n";
          break;
        default:
          value += "\n";
      }
      const end = start + header.length + scalar.source.length;
      return { value, type, comment: header.comment, range: [start, end, end] };
    }
    function parseBlockScalarHeader({ offset, props }, strict, onError) {
      if (props[0].type !== "block-scalar-header") {
        onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
        return null;
      }
      const { source } = props[0];
      const mode = source[0];
      let indent = 0;
      let chomp = "";
      let error = -1;
      for (let i = 1; i < source.length; ++i) {
        const ch = source[i];
        if (!chomp && (ch === "-" || ch === "+"))
          chomp = ch;
        else {
          const n = Number(ch);
          if (!indent && n)
            indent = n;
          else if (error === -1)
            error = offset + i;
        }
      }
      if (error !== -1)
        onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
      let hasSpace = false;
      let comment = "";
      let length = source.length;
      for (let i = 1; i < props.length; ++i) {
        const token = props[i];
        switch (token.type) {
          case "space":
            hasSpace = true;
          // fallthrough
          case "newline":
            length += token.source.length;
            break;
          case "comment":
            if (strict && !hasSpace) {
              const message = "Comments must be separated from other tokens by white space characters";
              onError(token, "MISSING_CHAR", message);
            }
            length += token.source.length;
            comment = token.source.substring(1);
            break;
          case "error":
            onError(token, "UNEXPECTED_TOKEN", token.message);
            length += token.source.length;
            break;
          /* istanbul ignore next should not happen */
          default: {
            const message = `Unexpected token in block scalar header: ${token.type}`;
            onError(token, "UNEXPECTED_TOKEN", message);
            const ts = token.source;
            if (ts && typeof ts === "string")
              length += ts.length;
          }
        }
      }
      return { mode, indent, chomp, comment, length };
    }
    function splitLines(source) {
      const split = source.split(/\n( *)/);
      const first = split[0];
      const m = first.match(/^( *)/);
      const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
      const lines = [line0];
      for (let i = 1; i < split.length; i += 2)
        lines.push([split[i], split[i + 1]]);
      return lines;
    }
    exports.resolveBlockScalar = resolveBlockScalar;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var resolveEnd = require_resolve_end();
    function resolveFlowScalar(scalar, strict, onError) {
      const { offset, type, source, end } = scalar;
      let _type;
      let value;
      const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
      switch (type) {
        case "scalar":
          _type = Scalar.Scalar.PLAIN;
          value = plainValue(source, _onError);
          break;
        case "single-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_SINGLE;
          value = singleQuotedValue(source, _onError);
          break;
        case "double-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_DOUBLE;
          value = doubleQuotedValue(source, _onError);
          break;
        /* istanbul ignore next should not happen */
        default:
          onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
          return {
            value: "",
            type: null,
            comment: "",
            range: [offset, offset + source.length, offset + source.length]
          };
      }
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
      return {
        value,
        type: _type,
        comment: re.comment,
        range: [offset, valueEnd, re.offset]
      };
    }
    function plainValue(source, onError) {
      let badChar = "";
      switch (source[0]) {
        /* istanbul ignore next should not happen */
        case "	":
          badChar = "a tab character";
          break;
        case ",":
          badChar = "flow indicator character ,";
          break;
        case "%":
          badChar = "directive indicator character %";
          break;
        case "|":
        case ">": {
          badChar = `block scalar indicator ${source[0]}`;
          break;
        }
        case "@":
        case "`": {
          badChar = `reserved character ${source[0]}`;
          break;
        }
      }
      if (badChar)
        onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
      return unfoldLines(source);
    }
    function singleQuotedValue(source, onError) {
      if (source[source.length - 1] !== "'" || source.length === 1)
        onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
      return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
    }
    function unfoldLines(source) {
      const line = /(.*?)\r?\n/sy;
      let match = line.exec(source);
      if (!match)
        return source;
      let trimEnd, trimBoth;
      try {
        trimEnd = new RegExp("(?<![ 	])[ 	]+$");
        trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
      } catch {
        trimEnd = /[ \t]+$/;
        trimBoth = /^[ \t]+|[ \t]+$/g;
      }
      let res = match[1].replace(trimEnd, "");
      let sep = " ";
      let pos = line.lastIndex;
      while (match = line.exec(source)) {
        const lm = match[1].replace(trimBoth, "");
        if (lm === "") {
          if (sep === "\n")
            res += sep;
          else
            sep = "\n";
        } else {
          res += sep + lm;
          sep = " ";
        }
        pos = line.lastIndex;
      }
      const last = /[ \t]*(.*)/sy;
      last.lastIndex = pos;
      match = last.exec(source);
      return res + sep + (match?.[1] ?? "");
    }
    function doubleQuotedValue(source, onError) {
      let res = "";
      for (let i = 1; i < source.length - 1; ++i) {
        const ch = source[i];
        if (ch === "\r" && source[i + 1] === "\n")
          continue;
        if (ch === "\n") {
          const { fold, offset } = foldNewline(source, i);
          res += fold;
          i = offset;
        } else if (ch === "\\") {
          let next = source[++i];
          const cc = escapeCodes[next];
          if (cc)
            res += cc;
          else if (next === "\n") {
            next = source[i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "\r" && source[i + 1] === "\n") {
            next = source[++i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "x" || next === "u" || next === "U") {
            const length = next === "x" ? 2 : next === "u" ? 4 : 8;
            res += parseCharCode(source, i + 1, length, onError);
            i += length;
          } else {
            const raw = source.substr(i - 1, 2);
            onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
            res += raw;
          }
        } else if (ch === " " || ch === "	") {
          const wsStart = i;
          let next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
          if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
            res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
        } else {
          res += ch;
        }
      }
      if (source[source.length - 1] !== '"' || source.length === 1)
        onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
      return res;
    }
    function foldNewline(source, offset) {
      let fold = "";
      let ch = source[offset + 1];
      while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
        if (ch === "\r" && source[offset + 2] !== "\n")
          break;
        if (ch === "\n")
          fold += "\n";
        offset += 1;
        ch = source[offset + 1];
      }
      if (!fold)
        fold = " ";
      return { fold, offset };
    }
    var escapeCodes = {
      "0": "\0",
      // null character
      a: "\x07",
      // bell character
      b: "\b",
      // backspace
      e: "\x1B",
      // escape character
      f: "\f",
      // form feed
      n: "\n",
      // line feed
      r: "\r",
      // carriage return
      t: "	",
      // horizontal tab
      v: "\v",
      // vertical tab
      N: "\x85",
      // Unicode next line
      _: "\xA0",
      // Unicode non-breaking space
      L: "\u2028",
      // Unicode line separator
      P: "\u2029",
      // Unicode paragraph separator
      " ": " ",
      '"': '"',
      "/": "/",
      "\\": "\\",
      "	": "	"
    };
    function parseCharCode(source, offset, length, onError) {
      const cc = source.substr(offset, length);
      const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
      const code = ok ? parseInt(cc, 16) : NaN;
      try {
        return String.fromCodePoint(code);
      } catch {
        const raw = source.substr(offset - 2, length + 2);
        onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        return raw;
      }
    }
    exports.resolveFlowScalar = resolveFlowScalar;
  }
});

// node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS({
  "node_modules/yaml/dist/compose/compose-scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    function composeScalar(ctx, token, tagToken, onError) {
      const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar.resolveFlowScalar(token, ctx.options.strict, onError);
      const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
      let tag;
      if (ctx.options.stringKeys && ctx.atKey) {
        tag = ctx.schema[identity.SCALAR];
      } else if (tagName)
        tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
      else if (token.type === "scalar")
        tag = findScalarTagByTest(ctx, value, token, onError);
      else
        tag = ctx.schema[identity.SCALAR];
      let scalar;
      try {
        const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
        scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
        scalar = new Scalar.Scalar(value);
      }
      scalar.range = range;
      scalar.source = value;
      if (type)
        scalar.type = type;
      if (tagName)
        scalar.tag = tagName;
      if (tag.format)
        scalar.format = tag.format;
      if (comment)
        scalar.comment = comment;
      return scalar;
    }
    function findScalarTagByName(schema, value, tagName, tagToken, onError) {
      if (tagName === "!")
        return schema[identity.SCALAR];
      const matchWithTest = [];
      for (const tag of schema.tags) {
        if (!tag.collection && tag.tag === tagName) {
          if (tag.default && tag.test)
            matchWithTest.push(tag);
          else
            return tag;
        }
      }
      for (const tag of matchWithTest)
        if (tag.test?.test(value))
          return tag;
      const kt = schema.knownTags[tagName];
      if (kt && !kt.collection) {
        schema.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
        return kt;
      }
      onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
      return schema[identity.SCALAR];
    }
    function findScalarTagByTest({ atKey, directives, schema }, value, token, onError) {
      const tag = schema.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema[identity.SCALAR];
      if (schema.compat) {
        const compat = schema.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema[identity.SCALAR];
        if (tag.tag !== compat.tag) {
          const ts = directives.tagString(tag.tag);
          const cs = directives.tagString(compat.tag);
          const msg = `Value may be parsed as either ${ts} or ${cs}`;
          onError(token, "TAG_RESOLVE_FAILED", msg, true);
        }
      }
      return tag;
    }
    exports.composeScalar = composeScalar;
  }
});

// node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS({
  "node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports) {
    "use strict";
    function emptyScalarPosition(offset, before, pos) {
      if (before) {
        pos ?? (pos = before.length);
        for (let i = pos - 1; i >= 0; --i) {
          let st = before[i];
          switch (st.type) {
            case "space":
            case "comment":
            case "newline":
              offset -= st.source.length;
              continue;
          }
          st = before[++i];
          while (st?.type === "space") {
            offset += st.source.length;
            st = before[++i];
          }
          break;
        }
      }
      return offset;
    }
    exports.emptyScalarPosition = emptyScalarPosition;
  }
});

// node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS({
  "node_modules/yaml/dist/compose/compose-node.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var composeCollection = require_compose_collection();
    var composeScalar = require_compose_scalar();
    var resolveEnd = require_resolve_end();
    var utilEmptyScalarPosition = require_util_empty_scalar_position();
    var CN = { composeNode, composeEmptyNode };
    function composeNode(ctx, token, props, onError) {
      const atKey = ctx.atKey;
      const { spaceBefore, comment, anchor, tag } = props;
      let node;
      let isSrcToken = true;
      switch (token.type) {
        case "alias":
          node = composeAlias(ctx, token, onError);
          if (anchor || tag)
            onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
          break;
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "block-scalar":
          node = composeScalar.composeScalar(ctx, token, tag, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
          break;
        case "block-map":
        case "block-seq":
        case "flow-collection":
          try {
            node = composeCollection.composeCollection(CN, ctx, token, props, onError);
            if (anchor)
              node.anchor = anchor.source.substring(1);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            onError(token, "RESOURCE_EXHAUSTION", message);
          }
          break;
        default: {
          const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
          onError(token, "UNEXPECTED_TOKEN", message);
          isSrcToken = false;
        }
      }
      node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
      if (anchor && node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
        const msg = "With stringKeys, all keys must be strings";
        onError(tag ?? token, "NON_STRING_KEY", msg);
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        if (token.type === "scalar" && token.source === "")
          node.comment = comment;
        else
          node.commentBefore = comment;
      }
      if (ctx.options.keepSourceTokens && isSrcToken)
        node.srcToken = token;
      return node;
    }
    function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
      const token = {
        type: "scalar",
        offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before, pos),
        indent: -1,
        source: ""
      };
      const node = composeScalar.composeScalar(ctx, token, tag, onError);
      if (anchor) {
        node.anchor = anchor.source.substring(1);
        if (node.anchor === "")
          onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        node.comment = comment;
        node.range[2] = end;
      }
      return node;
    }
    function composeAlias({ options }, { offset, source, end }, onError) {
      const alias = new Alias.Alias(source.substring(1));
      if (alias.source === "")
        onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
      if (alias.source.endsWith(":"))
        onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
      alias.range = [offset, valueEnd, re.offset];
      if (re.comment)
        alias.comment = re.comment;
      return alias;
    }
    exports.composeEmptyNode = composeEmptyNode;
    exports.composeNode = composeNode;
  }
});

// node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS({
  "node_modules/yaml/dist/compose/compose-doc.js"(exports) {
    "use strict";
    var Document = require_Document();
    var composeNode = require_compose_node();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    function composeDoc(options, directives, { offset, start, value, end }, onError) {
      const opts = Object.assign({ _directives: directives }, options);
      const doc = new Document.Document(void 0, opts);
      const ctx = {
        atKey: false,
        atRoot: true,
        directives: doc.directives,
        options: doc.options,
        schema: doc.schema
      };
      const props = resolveProps.resolveProps(start, {
        indicator: "doc-start",
        next: value ?? end?.[0],
        offset,
        onError,
        parentIndent: 0,
        startOnNewline: true
      });
      if (props.found) {
        doc.directives.docStart = true;
        if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
          onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
      }
      doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
      const contentEnd = doc.contents.range[2];
      const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
      if (re.comment)
        doc.comment = re.comment;
      doc.range = [offset, contentEnd, re.offset];
      return doc;
    }
    exports.composeDoc = composeDoc;
  }
});

// node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS({
  "node_modules/yaml/dist/compose/composer.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var directives = require_directives();
    var Document = require_Document();
    var errors = require_errors();
    var identity = require_identity();
    var composeDoc = require_compose_doc();
    var resolveEnd = require_resolve_end();
    function getErrorPos(src) {
      if (typeof src === "number")
        return [src, src + 1];
      if (Array.isArray(src))
        return src.length === 2 ? src : [src[0], src[1]];
      const { offset, source } = src;
      return [offset, offset + (typeof source === "string" ? source.length : 1)];
    }
    function parsePrelude(prelude) {
      let comment = "";
      let atComment = false;
      let afterEmptyLine = false;
      for (let i = 0; i < prelude.length; ++i) {
        const source = prelude[i];
        switch (source[0]) {
          case "#":
            comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
            atComment = true;
            afterEmptyLine = false;
            break;
          case "%":
            if (prelude[i + 1]?.[0] !== "#")
              i += 1;
            atComment = false;
            break;
          default:
            if (!atComment)
              afterEmptyLine = true;
            atComment = false;
        }
      }
      return { comment, afterEmptyLine };
    }
    var Composer = class {
      constructor(options = {}) {
        this.doc = null;
        this.atDirectives = false;
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
        this.onError = (source, code, message, warning) => {
          const pos = getErrorPos(source);
          if (warning)
            this.warnings.push(new errors.YAMLWarning(pos, code, message));
          else
            this.errors.push(new errors.YAMLParseError(pos, code, message));
        };
        this.directives = new directives.Directives({ version: options.version || "1.2" });
        this.options = options;
      }
      decorate(doc, afterDoc) {
        const { comment, afterEmptyLine } = parsePrelude(this.prelude);
        if (comment) {
          const dc = doc.contents;
          if (afterDoc) {
            doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
          } else if (afterEmptyLine || doc.directives.docStart || !dc) {
            doc.commentBefore = comment;
          } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
            let it = dc.items[0];
            if (identity.isPair(it))
              it = it.key;
            const cb = it.commentBefore;
            it.commentBefore = cb ? `${comment}
${cb}` : comment;
          } else {
            const cb = dc.commentBefore;
            dc.commentBefore = cb ? `${comment}
${cb}` : comment;
          }
        }
        if (afterDoc) {
          for (let i = 0; i < this.errors.length; ++i)
            doc.errors.push(this.errors[i]);
          for (let i = 0; i < this.warnings.length; ++i)
            doc.warnings.push(this.warnings[i]);
        } else {
          doc.errors = this.errors;
          doc.warnings = this.warnings;
        }
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
      }
      /**
       * Current stream status information.
       *
       * Mostly useful at the end of input for an empty stream.
       */
      streamInfo() {
        return {
          comment: parsePrelude(this.prelude).comment,
          directives: this.directives,
          errors: this.errors,
          warnings: this.warnings
        };
      }
      /**
       * Compose tokens into documents.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *compose(tokens, forceDoc = false, endOffset = -1) {
        for (const token of tokens)
          yield* this.next(token);
        yield* this.end(forceDoc, endOffset);
      }
      /** Advance the composer by one CST token. */
      *next(token) {
        if (node_process.env.LOG_STREAM)
          console.dir(token, { depth: null });
        switch (token.type) {
          case "directive":
            this.directives.add(token.source, (offset, message, warning) => {
              const pos = getErrorPos(token);
              pos[0] += offset;
              this.onError(pos, "BAD_DIRECTIVE", message, warning);
            });
            this.prelude.push(token.source);
            this.atDirectives = true;
            break;
          case "document": {
            const doc = composeDoc.composeDoc(this.options, this.directives, token, this.onError);
            if (this.atDirectives && !doc.directives.docStart)
              this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
            this.decorate(doc, false);
            if (this.doc)
              yield this.doc;
            this.doc = doc;
            this.atDirectives = false;
            break;
          }
          case "byte-order-mark":
          case "space":
            break;
          case "comment":
          case "newline":
            this.prelude.push(token.source);
            break;
          case "error": {
            const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
            const error = new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
            if (this.atDirectives || !this.doc)
              this.errors.push(error);
            else
              this.doc.errors.push(error);
            break;
          }
          case "doc-end": {
            if (!this.doc) {
              const msg = "Unexpected doc-end without preceding document";
              this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
              break;
            }
            this.doc.directives.docEnd = true;
            const end = resolveEnd.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
            this.decorate(this.doc, true);
            if (end.comment) {
              const dc = this.doc.comment;
              this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
            }
            this.doc.range[2] = end.offset;
            break;
          }
          default:
            this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
        }
      }
      /**
       * Call at end of input to yield any remaining document.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *end(forceDoc = false, endOffset = -1) {
        if (this.doc) {
          this.decorate(this.doc, true);
          yield this.doc;
          this.doc = null;
        } else if (forceDoc) {
          const opts = Object.assign({ _directives: this.directives }, this.options);
          const doc = new Document.Document(void 0, opts);
          if (this.atDirectives)
            this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
          doc.range = [0, endOffset, endOffset];
          this.decorate(doc, false);
          yield doc;
        }
      }
    };
    exports.Composer = Composer;
  }
});

// node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS({
  "node_modules/yaml/dist/parse/cst-scalar.js"(exports) {
    "use strict";
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    var errors = require_errors();
    var stringifyString = require_stringifyString();
    function resolveAsScalar(token, strict = true, onError) {
      if (token) {
        const _onError = (pos, code, message) => {
          const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
          if (onError)
            onError(offset, code, message);
          else
            throw new errors.YAMLParseError([offset, offset + 1], code, message);
        };
        switch (token.type) {
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return resolveFlowScalar.resolveFlowScalar(token, strict, _onError);
          case "block-scalar":
            return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token, _onError);
        }
      }
      return null;
    }
    function createScalarToken(value, context) {
      const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey,
        indent: indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      const end = context.end ?? [
        { type: "newline", offset: -1, indent, source: "\n" }
      ];
      switch (source[0]) {
        case "|":
        case ">": {
          const he = source.indexOf("\n");
          const head = source.substring(0, he);
          const body = source.substring(he + 1) + "\n";
          const props = [
            { type: "block-scalar-header", offset, indent, source: head }
          ];
          if (!addEndtoBlockProps(props, end))
            props.push({ type: "newline", offset: -1, indent, source: "\n" });
          return { type: "block-scalar", offset, indent, props, source: body };
        }
        case '"':
          return { type: "double-quoted-scalar", offset, indent, source, end };
        case "'":
          return { type: "single-quoted-scalar", offset, indent, source, end };
        default:
          return { type: "scalar", offset, indent, source, end };
      }
    }
    function setScalarValue(token, value, context = {}) {
      let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
      let indent = "indent" in token ? token.indent : null;
      if (afterKey && typeof indent === "number")
        indent += 2;
      if (!type)
        switch (token.type) {
          case "single-quoted-scalar":
            type = "QUOTE_SINGLE";
            break;
          case "double-quoted-scalar":
            type = "QUOTE_DOUBLE";
            break;
          case "block-scalar": {
            const header = token.props[0];
            if (header.type !== "block-scalar-header")
              throw new Error("Invalid block scalar header");
            type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
            break;
          }
          default:
            type = "PLAIN";
        }
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey: implicitKey || indent === null,
        indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      switch (source[0]) {
        case "|":
        case ">":
          setBlockScalarValue(token, source);
          break;
        case '"':
          setFlowScalarValue(token, source, "double-quoted-scalar");
          break;
        case "'":
          setFlowScalarValue(token, source, "single-quoted-scalar");
          break;
        default:
          setFlowScalarValue(token, source, "scalar");
      }
    }
    function setBlockScalarValue(token, source) {
      const he = source.indexOf("\n");
      const head = source.substring(0, he);
      const body = source.substring(he + 1) + "\n";
      if (token.type === "block-scalar") {
        const header = token.props[0];
        if (header.type !== "block-scalar-header")
          throw new Error("Invalid block scalar header");
        header.source = head;
        token.source = body;
      } else {
        const { offset } = token;
        const indent = "indent" in token ? token.indent : -1;
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type: "block-scalar", indent, props, source: body });
      }
    }
    function addEndtoBlockProps(props, end) {
      if (end)
        for (const st of end)
          switch (st.type) {
            case "space":
            case "comment":
              props.push(st);
              break;
            case "newline":
              props.push(st);
              return true;
          }
      return false;
    }
    function setFlowScalarValue(token, source, type) {
      switch (token.type) {
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          token.type = type;
          token.source = source;
          break;
        case "block-scalar": {
          const end = token.props.slice(1);
          let oa = source.length;
          if (token.props[0].type === "block-scalar-header")
            oa -= token.props[0].source.length;
          for (const tok of end)
            tok.offset += oa;
          delete token.props;
          Object.assign(token, { type, source, end });
          break;
        }
        case "block-map":
        case "block-seq": {
          const offset = token.offset + source.length;
          const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
          delete token.items;
          Object.assign(token, { type, source, end: [nl] });
          break;
        }
        default: {
          const indent = "indent" in token ? token.indent : -1;
          const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
          for (const key of Object.keys(token))
            if (key !== "type" && key !== "offset")
              delete token[key];
          Object.assign(token, { type, indent, source, end });
        }
      }
    }
    exports.createScalarToken = createScalarToken;
    exports.resolveAsScalar = resolveAsScalar;
    exports.setScalarValue = setScalarValue;
  }
});

// node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS({
  "node_modules/yaml/dist/parse/cst-stringify.js"(exports) {
    "use strict";
    var stringify = (cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst);
    function stringifyToken(token) {
      switch (token.type) {
        case "block-scalar": {
          let res = "";
          for (const tok of token.props)
            res += stringifyToken(tok);
          return res + token.source;
        }
        case "block-map":
        case "block-seq": {
          let res = "";
          for (const item of token.items)
            res += stringifyItem(item);
          return res;
        }
        case "flow-collection": {
          let res = token.start.source;
          for (const item of token.items)
            res += stringifyItem(item);
          for (const st of token.end)
            res += st.source;
          return res;
        }
        case "document": {
          let res = stringifyItem(token);
          if (token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
        default: {
          let res = token.source;
          if ("end" in token && token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
      }
    }
    function stringifyItem({ start, key, sep, value }) {
      let res = "";
      for (const st of start)
        res += st.source;
      if (key)
        res += stringifyToken(key);
      if (sep)
        for (const st of sep)
          res += st.source;
      if (value)
        res += stringifyToken(value);
      return res;
    }
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS({
  "node_modules/yaml/dist/parse/cst-visit.js"(exports) {
    "use strict";
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove item");
    function visit(cst, visitor) {
      if ("type" in cst && cst.type === "document")
        cst = { start: cst.start, value: cst.value };
      _visit(Object.freeze([]), cst, visitor);
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    visit.itemAtPath = (cst, path4) => {
      let item = cst;
      for (const [field, index] of path4) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path4) => {
      const parent = visit.itemAtPath(cst, path4.slice(0, -1));
      const field = path4[path4.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path4, item, visitor) {
      let ctrl = visitor(item, path4);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token = item[field];
        if (token && "items" in token) {
          for (let i = 0; i < token.items.length; ++i) {
            const ci = _visit(Object.freeze(path4.concat([[field, i]])), token.items[i], visitor);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              token.items.splice(i, 1);
              i -= 1;
            }
          }
          if (typeof ctrl === "function" && field === "key")
            ctrl = ctrl(item, path4);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path4) : ctrl;
    }
    exports.visit = visit;
  }
});

// node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS({
  "node_modules/yaml/dist/parse/cst.js"(exports) {
    "use strict";
    var cstScalar = require_cst_scalar();
    var cstStringify = require_cst_stringify();
    var cstVisit = require_cst_visit();
    var BOM = "\uFEFF";
    var DOCUMENT = "";
    var FLOW_END = "";
    var SCALAR = "";
    var isCollection = (token) => !!token && "items" in token;
    var isScalar = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
    function prettyToken(token) {
      switch (token) {
        case BOM:
          return "<BOM>";
        case DOCUMENT:
          return "<DOC>";
        case FLOW_END:
          return "<FLOW_END>";
        case SCALAR:
          return "<SCALAR>";
        default:
          return JSON.stringify(token);
      }
    }
    function tokenType(source) {
      switch (source) {
        case BOM:
          return "byte-order-mark";
        case DOCUMENT:
          return "doc-mode";
        case FLOW_END:
          return "flow-error-end";
        case SCALAR:
          return "scalar";
        case "---":
          return "doc-start";
        case "...":
          return "doc-end";
        case "":
        case "\n":
        case "\r\n":
          return "newline";
        case "-":
          return "seq-item-ind";
        case "?":
          return "explicit-key-ind";
        case ":":
          return "map-value-ind";
        case "{":
          return "flow-map-start";
        case "}":
          return "flow-map-end";
        case "[":
          return "flow-seq-start";
        case "]":
          return "flow-seq-end";
        case ",":
          return "comma";
      }
      switch (source[0]) {
        case " ":
        case "	":
          return "space";
        case "#":
          return "comment";
        case "%":
          return "directive-line";
        case "*":
          return "alias";
        case "&":
          return "anchor";
        case "!":
          return "tag";
        case "'":
          return "single-quoted-scalar";
        case '"':
          return "double-quoted-scalar";
        case "|":
        case ">":
          return "block-scalar-header";
      }
      return null;
    }
    exports.createScalarToken = cstScalar.createScalarToken;
    exports.resolveAsScalar = cstScalar.resolveAsScalar;
    exports.setScalarValue = cstScalar.setScalarValue;
    exports.stringify = cstStringify.stringify;
    exports.visit = cstVisit.visit;
    exports.BOM = BOM;
    exports.DOCUMENT = DOCUMENT;
    exports.FLOW_END = FLOW_END;
    exports.SCALAR = SCALAR;
    exports.isCollection = isCollection;
    exports.isScalar = isScalar;
    exports.prettyToken = prettyToken;
    exports.tokenType = tokenType;
  }
});

// node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS({
  "node_modules/yaml/dist/parse/lexer.js"(exports) {
    "use strict";
    var cst = require_cst();
    function isEmpty(ch) {
      switch (ch) {
        case void 0:
        case " ":
        case "\n":
        case "\r":
        case "	":
          return true;
        default:
          return false;
      }
    }
    var hexDigits = new Set("0123456789ABCDEFabcdef");
    var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
    var flowIndicatorChars = new Set(",[]{}");
    var invalidAnchorChars = new Set(" ,[]{}\n\r	");
    var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
    var Lexer = class {
      constructor() {
        this.atEnd = false;
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        this.buffer = "";
        this.flowKey = false;
        this.flowLevel = 0;
        this.indentNext = 0;
        this.indentValue = 0;
        this.lineEndPos = null;
        this.next = null;
        this.pos = 0;
      }
      /**
       * Generate YAML tokens from the `source` string. If `incomplete`,
       * a part of the last line may be left as a buffer for the next call.
       *
       * @returns A generator of lexical tokens
       */
      *lex(source, incomplete = false) {
        if (source) {
          if (typeof source !== "string")
            throw TypeError("source is not a string");
          this.buffer = this.buffer ? this.buffer + source : source;
          this.lineEndPos = null;
        }
        this.atEnd = !incomplete;
        let next = this.next ?? "stream";
        while (next && (incomplete || this.hasChars(1)))
          next = yield* this.parseNext(next);
      }
      atLineEnd() {
        let i = this.pos;
        let ch = this.buffer[i];
        while (ch === " " || ch === "	")
          ch = this.buffer[++i];
        if (!ch || ch === "#" || ch === "\n")
          return true;
        if (ch === "\r")
          return this.buffer[i + 1] === "\n";
        return false;
      }
      charAt(n) {
        return this.buffer[this.pos + n];
      }
      continueScalar(offset) {
        let ch = this.buffer[offset];
        if (this.indentNext > 0) {
          let indent = 0;
          while (ch === " ")
            ch = this.buffer[++indent + offset];
          if (ch === "\r") {
            const next = this.buffer[indent + offset + 1];
            if (next === "\n" || !next && !this.atEnd)
              return offset + indent + 1;
          }
          return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
        }
        if (ch === "-" || ch === ".") {
          const dt = this.buffer.substr(offset, 3);
          if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
            return -1;
        }
        return offset;
      }
      getLine() {
        let end = this.lineEndPos;
        if (typeof end !== "number" || end !== -1 && end < this.pos) {
          end = this.buffer.indexOf("\n", this.pos);
          this.lineEndPos = end;
        }
        if (end === -1)
          return this.atEnd ? this.buffer.substring(this.pos) : null;
        if (this.buffer[end - 1] === "\r")
          end -= 1;
        return this.buffer.substring(this.pos, end);
      }
      hasChars(n) {
        return this.pos + n <= this.buffer.length;
      }
      setNext(state) {
        this.buffer = this.buffer.substring(this.pos);
        this.pos = 0;
        this.lineEndPos = null;
        this.next = state;
        return null;
      }
      peek(n) {
        return this.buffer.substr(this.pos, n);
      }
      *parseNext(next) {
        switch (next) {
          case "stream":
            return yield* this.parseStream();
          case "line-start":
            return yield* this.parseLineStart();
          case "block-start":
            return yield* this.parseBlockStart();
          case "doc":
            return yield* this.parseDocument();
          case "flow":
            return yield* this.parseFlowCollection();
          case "quoted-scalar":
            return yield* this.parseQuotedScalar();
          case "block-scalar":
            return yield* this.parseBlockScalar();
          case "plain-scalar":
            return yield* this.parsePlainScalar();
        }
      }
      *parseStream() {
        let line = this.getLine();
        if (line === null)
          return this.setNext("stream");
        if (line[0] === cst.BOM) {
          yield* this.pushCount(1);
          line = line.substring(1);
        }
        if (line[0] === "%") {
          let dirEnd = line.length;
          let cs = line.indexOf("#");
          while (cs !== -1) {
            const ch = line[cs - 1];
            if (ch === " " || ch === "	") {
              dirEnd = cs - 1;
              break;
            } else {
              cs = line.indexOf("#", cs + 1);
            }
          }
          while (true) {
            const ch = line[dirEnd - 1];
            if (ch === " " || ch === "	")
              dirEnd -= 1;
            else
              break;
          }
          const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
          yield* this.pushCount(line.length - n);
          this.pushNewline();
          return "stream";
        }
        if (this.atLineEnd()) {
          const sp = yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - sp);
          yield* this.pushNewline();
          return "stream";
        }
        yield cst.DOCUMENT;
        return yield* this.parseLineStart();
      }
      *parseLineStart() {
        const ch = this.charAt(0);
        if (!ch && !this.atEnd)
          return this.setNext("line-start");
        if (ch === "-" || ch === ".") {
          if (!this.atEnd && !this.hasChars(4))
            return this.setNext("line-start");
          const s = this.peek(3);
          if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
            yield* this.pushCount(3);
            this.indentValue = 0;
            this.indentNext = 0;
            return s === "---" ? "doc" : "stream";
          }
        }
        this.indentValue = yield* this.pushSpaces(false);
        if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
          this.indentNext = this.indentValue;
        return yield* this.parseBlockStart();
      }
      *parseBlockStart() {
        const [ch0, ch1] = this.peek(2);
        if (!ch1 && !this.atEnd)
          return this.setNext("block-start");
        if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
          const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
          this.indentNext = this.indentValue + 1;
          this.indentValue += n;
          return "block-start";
        }
        return "doc";
      }
      *parseDocument() {
        yield* this.pushSpaces(true);
        const line = this.getLine();
        if (line === null)
          return this.setNext("doc");
        let n = yield* this.pushIndicators();
        switch (line[n]) {
          case "#":
            yield* this.pushCount(line.length - n);
          // fallthrough
          case void 0:
            yield* this.pushNewline();
            return yield* this.parseLineStart();
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel = 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            return "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "doc";
          case '"':
          case "'":
            return yield* this.parseQuotedScalar();
          case "|":
          case ">":
            n += yield* this.parseBlockScalarHeader();
            n += yield* this.pushSpaces(true);
            yield* this.pushCount(line.length - n);
            yield* this.pushNewline();
            return yield* this.parseBlockScalar();
          default:
            return yield* this.parsePlainScalar();
        }
      }
      *parseFlowCollection() {
        let nl, sp;
        let indent = -1;
        do {
          nl = yield* this.pushNewline();
          if (nl > 0) {
            sp = yield* this.pushSpaces(false);
            this.indentValue = indent = sp;
          } else {
            sp = 0;
          }
          sp += yield* this.pushSpaces(true);
        } while (nl + sp > 0);
        const line = this.getLine();
        if (line === null)
          return this.setNext("flow");
        if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
          const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
          if (!atFlowEndMarker) {
            this.flowLevel = 0;
            yield cst.FLOW_END;
            return yield* this.parseLineStart();
          }
        }
        let n = 0;
        while (line[n] === ",") {
          n += yield* this.pushCount(1);
          n += yield* this.pushSpaces(true);
          this.flowKey = false;
        }
        n += yield* this.pushIndicators();
        switch (line[n]) {
          case void 0:
            return "flow";
          case "#":
            yield* this.pushCount(line.length - n);
            return "flow";
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel += 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            this.flowKey = true;
            this.flowLevel -= 1;
            return this.flowLevel ? "flow" : "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "flow";
          case '"':
          case "'":
            this.flowKey = true;
            return yield* this.parseQuotedScalar();
          case ":": {
            const next = this.charAt(1);
            if (this.flowKey || isEmpty(next) || next === ",") {
              this.flowKey = false;
              yield* this.pushCount(1);
              yield* this.pushSpaces(true);
              return "flow";
            }
          }
          // fallthrough
          default:
            this.flowKey = false;
            return yield* this.parsePlainScalar();
        }
      }
      *parseQuotedScalar() {
        const quote = this.charAt(0);
        let end = this.buffer.indexOf(quote, this.pos + 1);
        if (quote === "'") {
          while (end !== -1 && this.buffer[end + 1] === "'")
            end = this.buffer.indexOf("'", end + 2);
        } else {
          while (end !== -1) {
            let n = 0;
            while (this.buffer[end - 1 - n] === "\\")
              n += 1;
            if (n % 2 === 0)
              break;
            end = this.buffer.indexOf('"', end + 1);
          }
        }
        const qb = this.buffer.substring(0, end);
        let nl = qb.indexOf("\n", this.pos);
        if (nl !== -1) {
          while (nl !== -1) {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = qb.indexOf("\n", cs);
          }
          if (nl !== -1) {
            end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
          }
        }
        if (end === -1) {
          if (!this.atEnd)
            return this.setNext("quoted-scalar");
          end = this.buffer.length;
        }
        yield* this.pushToIndex(end + 1, false);
        return this.flowLevel ? "flow" : "doc";
      }
      *parseBlockScalarHeader() {
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        let i = this.pos;
        while (true) {
          const ch = this.buffer[++i];
          if (ch === "+")
            this.blockScalarKeep = true;
          else if (ch > "0" && ch <= "9")
            this.blockScalarIndent = Number(ch) - 1;
          else if (ch !== "-")
            break;
        }
        return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
      }
      *parseBlockScalar() {
        let nl = this.pos - 1;
        let indent = 0;
        let ch;
        loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
          switch (ch) {
            case " ":
              indent += 1;
              break;
            case "\n":
              nl = i2;
              indent = 0;
              break;
            case "\r": {
              const next = this.buffer[i2 + 1];
              if (!next && !this.atEnd)
                return this.setNext("block-scalar");
              if (next === "\n")
                break;
            }
            // fallthrough
            default:
              break loop;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("block-scalar");
        if (indent >= this.indentNext) {
          if (this.blockScalarIndent === -1)
            this.indentNext = indent;
          else {
            this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
          }
          do {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = this.buffer.indexOf("\n", cs);
          } while (nl !== -1);
          if (nl === -1) {
            if (!this.atEnd)
              return this.setNext("block-scalar");
            nl = this.buffer.length;
          }
        }
        let i = nl + 1;
        ch = this.buffer[i];
        while (ch === " ")
          ch = this.buffer[++i];
        if (ch === "	") {
          while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
            ch = this.buffer[++i];
          nl = i - 1;
        } else if (!this.blockScalarKeep) {
          do {
            let i2 = nl - 1;
            let ch2 = this.buffer[i2];
            if (ch2 === "\r")
              ch2 = this.buffer[--i2];
            const lastChar = i2;
            while (ch2 === " ")
              ch2 = this.buffer[--i2];
            if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
              nl = i2;
            else
              break;
          } while (true);
        }
        yield cst.SCALAR;
        yield* this.pushToIndex(nl + 1, true);
        return yield* this.parseLineStart();
      }
      *parsePlainScalar() {
        const inFlow = this.flowLevel > 0;
        let end = this.pos - 1;
        let i = this.pos - 1;
        let ch;
        while (ch = this.buffer[++i]) {
          if (ch === ":") {
            const next = this.buffer[i + 1];
            if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
              break;
            end = i;
          } else if (isEmpty(ch)) {
            let next = this.buffer[i + 1];
            if (ch === "\r") {
              if (next === "\n") {
                i += 1;
                ch = "\n";
                next = this.buffer[i + 1];
              } else
                end = i;
            }
            if (next === "#" || inFlow && flowIndicatorChars.has(next))
              break;
            if (ch === "\n") {
              const cs = this.continueScalar(i + 1);
              if (cs === -1)
                break;
              i = Math.max(i, cs - 2);
            }
          } else {
            if (inFlow && flowIndicatorChars.has(ch))
              break;
            end = i;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("plain-scalar");
        yield cst.SCALAR;
        yield* this.pushToIndex(end + 1, true);
        return inFlow ? "flow" : "doc";
      }
      *pushCount(n) {
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos += n;
          return n;
        }
        return 0;
      }
      *pushToIndex(i, allowEmpty) {
        const s = this.buffer.slice(this.pos, i);
        if (s) {
          yield s;
          this.pos += s.length;
          return s.length;
        } else if (allowEmpty)
          yield "";
        return 0;
      }
      *pushIndicators() {
        let n = 0;
        loop: while (true) {
          switch (this.charAt(0)) {
            case "!":
              n += yield* this.pushTag();
              n += yield* this.pushSpaces(true);
              continue loop;
            case "&":
              n += yield* this.pushUntil(isNotAnchorChar);
              n += yield* this.pushSpaces(true);
              continue loop;
            case "-":
            // this is an error
            case "?":
            // this is an error outside flow collections
            case ":": {
              const inFlow = this.flowLevel > 0;
              const ch1 = this.charAt(1);
              if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                if (!inFlow)
                  this.indentNext = this.indentValue + 1;
                else if (this.flowKey)
                  this.flowKey = false;
                n += yield* this.pushCount(1);
                n += yield* this.pushSpaces(true);
                continue loop;
              }
            }
          }
          break loop;
        }
        return n;
      }
      *pushTag() {
        if (this.charAt(1) === "<") {
          let i = this.pos + 2;
          let ch = this.buffer[i];
          while (!isEmpty(ch) && ch !== ">")
            ch = this.buffer[++i];
          return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
        } else {
          let i = this.pos + 1;
          let ch = this.buffer[i];
          while (ch) {
            if (tagChars.has(ch))
              ch = this.buffer[++i];
            else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
              ch = this.buffer[i += 3];
            } else
              break;
          }
          return yield* this.pushToIndex(i, false);
        }
      }
      *pushNewline() {
        const ch = this.buffer[this.pos];
        if (ch === "\n")
          return yield* this.pushCount(1);
        else if (ch === "\r" && this.charAt(1) === "\n")
          return yield* this.pushCount(2);
        else
          return 0;
      }
      *pushSpaces(allowTabs) {
        let i = this.pos - 1;
        let ch;
        do {
          ch = this.buffer[++i];
        } while (ch === " " || allowTabs && ch === "	");
        const n = i - this.pos;
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos = i;
        }
        return n;
      }
      *pushUntil(test) {
        let i = this.pos;
        let ch = this.buffer[i];
        while (!test(ch))
          ch = this.buffer[++i];
        return yield* this.pushToIndex(i, false);
      }
    };
    exports.Lexer = Lexer;
  }
});

// node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS({
  "node_modules/yaml/dist/parse/line-counter.js"(exports) {
    "use strict";
    var LineCounter = class {
      constructor() {
        this.lineStarts = [];
        this.addNewLine = (offset) => this.lineStarts.push(offset);
        this.linePos = (offset) => {
          let low = 0;
          let high = this.lineStarts.length;
          while (low < high) {
            const mid = low + high >> 1;
            if (this.lineStarts[mid] < offset)
              low = mid + 1;
            else
              high = mid;
          }
          if (this.lineStarts[low] === offset)
            return { line: low + 1, col: 1 };
          if (low === 0)
            return { line: 0, col: offset };
          const start = this.lineStarts[low - 1];
          return { line: low, col: offset - start + 1 };
        };
      }
    };
    exports.LineCounter = LineCounter;
  }
});

// node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS({
  "node_modules/yaml/dist/parse/parser.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var cst = require_cst();
    var lexer = require_lexer();
    function includesToken(list3, type) {
      for (let i = 0; i < list3.length; ++i)
        if (list3[i].type === type)
          return true;
      return false;
    }
    function findNonEmptyIndex(list3) {
      for (let i = 0; i < list3.length; ++i) {
        switch (list3[i].type) {
          case "space":
          case "comment":
          case "newline":
            break;
          default:
            return i;
        }
      }
      return -1;
    }
    function isFlowToken(token) {
      switch (token?.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "flow-collection":
          return true;
        default:
          return false;
      }
    }
    function getPrevProps(parent) {
      switch (parent.type) {
        case "document":
          return parent.start;
        case "block-map": {
          const it = parent.items[parent.items.length - 1];
          return it.sep ?? it.start;
        }
        case "block-seq":
          return parent.items[parent.items.length - 1].start;
        /* istanbul ignore next should not happen */
        default:
          return [];
      }
    }
    function getFirstKeyStartProps(prev) {
      if (prev.length === 0)
        return [];
      let i = prev.length;
      loop: while (--i >= 0) {
        switch (prev[i].type) {
          case "doc-start":
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
          case "newline":
            break loop;
        }
      }
      while (prev[++i]?.type === "space") {
      }
      return prev.splice(i, prev.length);
    }
    function arrayPushArray(target, source) {
      if (source.length < 1e5)
        Array.prototype.push.apply(target, source);
      else
        for (let i = 0; i < source.length; ++i)
          target.push(source[i]);
    }
    function fixFlowSeqItems(fc) {
      if (fc.start.type === "flow-seq-start") {
        for (const it of fc.items) {
          if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
            if (it.key)
              it.value = it.key;
            delete it.key;
            if (isFlowToken(it.value)) {
              if (it.value.end)
                arrayPushArray(it.value.end, it.sep);
              else
                it.value.end = it.sep;
            } else
              arrayPushArray(it.start, it.sep);
            delete it.sep;
          }
        }
      }
    }
    var Parser = class {
      /**
       * @param onNewLine - If defined, called separately with the start position of
       *   each new line (in `parse()`, including the start of input).
       */
      constructor(onNewLine) {
        this.atNewLine = true;
        this.atScalar = false;
        this.indent = 0;
        this.offset = 0;
        this.onKeyLine = false;
        this.stack = [];
        this.source = "";
        this.type = "";
        this.lexer = new lexer.Lexer();
        this.onNewLine = onNewLine;
      }
      /**
       * Parse `source` as a YAML stream.
       * If `incomplete`, a part of the last line may be left as a buffer for the next call.
       *
       * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
       *
       * @returns A generator of tokens representing each directive, document, and other structure.
       */
      *parse(source, incomplete = false) {
        if (this.onNewLine && this.offset === 0)
          this.onNewLine(0);
        for (const lexeme of this.lexer.lex(source, incomplete))
          yield* this.next(lexeme);
        if (!incomplete)
          yield* this.end();
      }
      /**
       * Advance the parser by the `source` of one lexical token.
       */
      *next(source) {
        this.source = source;
        if (node_process.env.LOG_TOKENS)
          console.log("|", cst.prettyToken(source));
        if (this.atScalar) {
          this.atScalar = false;
          yield* this.step();
          this.offset += source.length;
          return;
        }
        const type = cst.tokenType(source);
        if (!type) {
          const message = `Not a YAML token: ${source}`;
          yield* this.pop({ type: "error", offset: this.offset, message, source });
          this.offset += source.length;
        } else if (type === "scalar") {
          this.atNewLine = false;
          this.atScalar = true;
          this.type = "scalar";
        } else {
          this.type = type;
          yield* this.step();
          switch (type) {
            case "newline":
              this.atNewLine = true;
              this.indent = 0;
              if (this.onNewLine)
                this.onNewLine(this.offset + source.length);
              break;
            case "space":
              if (this.atNewLine && source[0] === " ")
                this.indent += source.length;
              break;
            case "explicit-key-ind":
            case "map-value-ind":
            case "seq-item-ind":
              if (this.atNewLine)
                this.indent += source.length;
              break;
            case "doc-mode":
            case "flow-error-end":
              return;
            default:
              this.atNewLine = false;
          }
          this.offset += source.length;
        }
      }
      /** Call at end of input to push out any remaining constructions */
      *end() {
        while (this.stack.length > 0)
          yield* this.pop();
      }
      get sourceToken() {
        const st = {
          type: this.type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
        return st;
      }
      *step() {
        const top = this.peek(1);
        if (this.type === "doc-end" && top?.type !== "doc-end") {
          while (this.stack.length > 0)
            yield* this.pop();
          this.stack.push({
            type: "doc-end",
            offset: this.offset,
            source: this.source
          });
          return;
        }
        if (!top)
          return yield* this.stream();
        switch (top.type) {
          case "document":
            return yield* this.document(top);
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return yield* this.scalar(top);
          case "block-scalar":
            return yield* this.blockScalar(top);
          case "block-map":
            return yield* this.blockMap(top);
          case "block-seq":
            return yield* this.blockSequence(top);
          case "flow-collection":
            return yield* this.flowCollection(top);
          case "doc-end":
            return yield* this.documentEnd(top);
        }
        yield* this.pop();
      }
      peek(n) {
        return this.stack[this.stack.length - n];
      }
      *pop(error) {
        const token = error ?? this.stack.pop();
        if (!token) {
          const message = "Tried to pop an empty stack";
          yield { type: "error", offset: this.offset, source: "", message };
        } else if (this.stack.length === 0) {
          yield token;
        } else {
          const top = this.peek(1);
          if (token.type === "block-scalar") {
            token.indent = "indent" in top ? top.indent : 0;
          } else if (token.type === "flow-collection" && top.type === "document") {
            token.indent = 0;
          }
          if (token.type === "flow-collection")
            fixFlowSeqItems(token);
          switch (top.type) {
            case "document":
              top.value = token;
              break;
            case "block-scalar":
              top.props.push(token);
              break;
            case "block-map": {
              const it = top.items[top.items.length - 1];
              if (it.value) {
                top.items.push({ start: [], key: token, sep: [] });
                this.onKeyLine = true;
                return;
              } else if (it.sep) {
                it.value = token;
              } else {
                Object.assign(it, { key: token, sep: [] });
                this.onKeyLine = !it.explicitKey;
                return;
              }
              break;
            }
            case "block-seq": {
              const it = top.items[top.items.length - 1];
              if (it.value)
                top.items.push({ start: [], value: token });
              else
                it.value = token;
              break;
            }
            case "flow-collection": {
              const it = top.items[top.items.length - 1];
              if (!it || it.value)
                top.items.push({ start: [], key: token, sep: [] });
              else if (it.sep)
                it.value = token;
              else
                Object.assign(it, { key: token, sep: [] });
              return;
            }
            /* istanbul ignore next should not happen */
            default:
              yield* this.pop();
              yield* this.pop(token);
          }
          if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
            const last = token.items[token.items.length - 1];
            if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
              if (top.type === "document")
                top.end = last.start;
              else
                top.items.push({ start: last.start });
              token.items.splice(-1, 1);
            }
          }
        }
      }
      *stream() {
        switch (this.type) {
          case "directive-line":
            yield { type: "directive", offset: this.offset, source: this.source };
            return;
          case "byte-order-mark":
          case "space":
          case "comment":
          case "newline":
            yield this.sourceToken;
            return;
          case "doc-mode":
          case "doc-start": {
            const doc = {
              type: "document",
              offset: this.offset,
              start: []
            };
            if (this.type === "doc-start")
              doc.start.push(this.sourceToken);
            this.stack.push(doc);
            return;
          }
        }
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML stream`,
          source: this.source
        };
      }
      *document(doc) {
        if (doc.value)
          return yield* this.lineEnd(doc);
        switch (this.type) {
          case "doc-start": {
            if (findNonEmptyIndex(doc.start) !== -1) {
              yield* this.pop();
              yield* this.step();
            } else
              doc.start.push(this.sourceToken);
            return;
          }
          case "anchor":
          case "tag":
          case "space":
          case "comment":
          case "newline":
            doc.start.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(doc);
        if (bv)
          this.stack.push(bv);
        else {
          yield {
            type: "error",
            offset: this.offset,
            message: `Unexpected ${this.type} token in YAML document`,
            source: this.source
          };
        }
      }
      *scalar(scalar) {
        if (this.type === "map-value-ind") {
          const prev = getPrevProps(this.peek(2));
          const start = getFirstKeyStartProps(prev);
          let sep;
          if (scalar.end) {
            sep = scalar.end;
            sep.push(this.sourceToken);
            delete scalar.end;
          } else
            sep = [this.sourceToken];
          const map = {
            type: "block-map",
            offset: scalar.offset,
            indent: scalar.indent,
            items: [{ start, key: scalar, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map;
        } else
          yield* this.lineEnd(scalar);
      }
      *blockScalar(scalar) {
        switch (this.type) {
          case "space":
          case "comment":
          case "newline":
            scalar.props.push(this.sourceToken);
            return;
          case "scalar":
            scalar.source = this.source;
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine) {
              let nl = this.source.indexOf("\n") + 1;
              while (nl !== 0) {
                this.onNewLine(this.offset + nl);
                nl = this.source.indexOf("\n", nl) + 1;
              }
            }
            yield* this.pop();
            break;
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.step();
        }
      }
      *blockMap(map) {
        const it = map.items[map.items.length - 1];
        switch (this.type) {
          case "newline":
            this.onKeyLine = false;
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "space":
          case "comment":
            if (it.value) {
              map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              if (this.atIndentedComment(it.start, map.indent)) {
                const prev = map.items[map.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  map.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
        }
        if (this.indent >= map.indent) {
          const atMapIndent = !this.onKeyLine && this.indent === map.indent;
          const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
          let start = [];
          if (atNextItem && it.sep && !it.value) {
            const nl = [];
            for (let i = 0; i < it.sep.length; ++i) {
              const st = it.sep[i];
              switch (st.type) {
                case "newline":
                  nl.push(i);
                  break;
                case "space":
                  break;
                case "comment":
                  if (st.indent > map.indent)
                    nl.length = 0;
                  break;
                default:
                  nl.length = 0;
              }
            }
            if (nl.length >= 2)
              start = it.sep.splice(nl[1]);
          }
          switch (this.type) {
            case "anchor":
            case "tag":
              if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start });
                this.onKeyLine = true;
              } else if (it.sep) {
                it.sep.push(this.sourceToken);
              } else {
                it.start.push(this.sourceToken);
              }
              return;
            case "explicit-key-ind":
              if (!it.sep && !it.explicitKey) {
                it.start.push(this.sourceToken);
                it.explicitKey = true;
              } else if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start, explicitKey: true });
              } else {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [this.sourceToken], explicitKey: true }]
                });
              }
              this.onKeyLine = true;
              return;
            case "map-value-ind":
              if (it.explicitKey) {
                if (!it.sep) {
                  if (includesToken(it.start, "newline")) {
                    Object.assign(it, { key: null, sep: [this.sourceToken] });
                  } else {
                    const start2 = getFirstKeyStartProps(it.start);
                    this.stack.push({
                      type: "block-map",
                      offset: this.offset,
                      indent: this.indent,
                      items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                    });
                  }
                } else if (it.value) {
                  map.items.push({ start: [], key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start, key: null, sep: [this.sourceToken] }]
                  });
                } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                  const start2 = getFirstKeyStartProps(it.start);
                  const key = it.key;
                  const sep = it.sep;
                  sep.push(this.sourceToken);
                  delete it.key;
                  delete it.sep;
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key, sep }]
                  });
                } else if (start.length > 0) {
                  it.sep = it.sep.concat(start, this.sourceToken);
                } else {
                  it.sep.push(this.sourceToken);
                }
              } else {
                if (!it.sep) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else if (it.value || atNextItem) {
                  map.items.push({ start, key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: [], key: null, sep: [this.sourceToken] }]
                  });
                } else {
                  it.sep.push(this.sourceToken);
                }
              }
              this.onKeyLine = true;
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs5 = this.flowScalar(this.type);
              if (atNextItem || it.value) {
                map.items.push({ start, key: fs5, sep: [] });
                this.onKeyLine = true;
              } else if (it.sep) {
                this.stack.push(fs5);
              } else {
                Object.assign(it, { key: fs5, sep: [] });
                this.onKeyLine = true;
              }
              return;
            }
            default: {
              const bv = this.startBlockValue(map);
              if (bv) {
                if (bv.type === "block-seq") {
                  if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                    yield* this.pop({
                      type: "error",
                      offset: this.offset,
                      message: "Unexpected block-seq-ind on same line with key",
                      source: this.source
                    });
                    return;
                  }
                } else if (atMapIndent) {
                  map.items.push({ start });
                }
                this.stack.push(bv);
                return;
              }
            }
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *blockSequence(seq) {
        const it = seq.items[seq.items.length - 1];
        switch (this.type) {
          case "newline":
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                seq.items.push({ start: [this.sourceToken] });
            } else
              it.start.push(this.sourceToken);
            return;
          case "space":
          case "comment":
            if (it.value)
              seq.items.push({ start: [this.sourceToken] });
            else {
              if (this.atIndentedComment(it.start, seq.indent)) {
                const prev = seq.items[seq.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  seq.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
          case "anchor":
          case "tag":
            if (it.value || this.indent <= seq.indent)
              break;
            it.start.push(this.sourceToken);
            return;
          case "seq-item-ind":
            if (this.indent !== seq.indent)
              break;
            if (it.value || includesToken(it.start, "seq-item-ind"))
              seq.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
        }
        if (this.indent > seq.indent) {
          const bv = this.startBlockValue(seq);
          if (bv) {
            this.stack.push(bv);
            return;
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *flowCollection(fc) {
        const it = fc.items[fc.items.length - 1];
        if (this.type === "flow-error-end") {
          let top;
          do {
            yield* this.pop();
            top = this.peek(1);
          } while (top?.type === "flow-collection");
        } else if (fc.end.length === 0) {
          switch (this.type) {
            case "comma":
            case "explicit-key-ind":
              if (!it || it.sep)
                fc.items.push({ start: [this.sourceToken] });
              else
                it.start.push(this.sourceToken);
              return;
            case "map-value-ind":
              if (!it || it.value)
                fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              return;
            case "space":
            case "comment":
            case "newline":
            case "anchor":
            case "tag":
              if (!it || it.value)
                fc.items.push({ start: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                it.start.push(this.sourceToken);
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs5 = this.flowScalar(this.type);
              if (!it || it.value)
                fc.items.push({ start: [], key: fs5, sep: [] });
              else if (it.sep)
                this.stack.push(fs5);
              else
                Object.assign(it, { key: fs5, sep: [] });
              return;
            }
            case "flow-map-end":
            case "flow-seq-end":
              fc.end.push(this.sourceToken);
              return;
          }
          const bv = this.startBlockValue(fc);
          if (bv)
            this.stack.push(bv);
          else {
            yield* this.pop();
            yield* this.step();
          }
        } else {
          const parent = this.peek(2);
          if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
            yield* this.pop();
            yield* this.step();
          } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            fixFlowSeqItems(fc);
            const sep = fc.end.splice(1, fc.end.length);
            sep.push(this.sourceToken);
            const map = {
              type: "block-map",
              offset: fc.offset,
              indent: fc.indent,
              items: [{ start, key: fc, sep }]
            };
            this.onKeyLine = true;
            this.stack[this.stack.length - 1] = map;
          } else {
            yield* this.lineEnd(fc);
          }
        }
      }
      flowScalar(type) {
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        return {
          type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
      }
      startBlockValue(parent) {
        switch (this.type) {
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return this.flowScalar(this.type);
          case "block-scalar-header":
            return {
              type: "block-scalar",
              offset: this.offset,
              indent: this.indent,
              props: [this.sourceToken],
              source: ""
            };
          case "flow-map-start":
          case "flow-seq-start":
            return {
              type: "flow-collection",
              offset: this.offset,
              indent: this.indent,
              start: this.sourceToken,
              items: [],
              end: []
            };
          case "seq-item-ind":
            return {
              type: "block-seq",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken] }]
            };
          case "explicit-key-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            start.push(this.sourceToken);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, explicitKey: true }]
            };
          }
          case "map-value-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, key: null, sep: [this.sourceToken] }]
            };
          }
        }
        return null;
      }
      atIndentedComment(start, indent) {
        if (this.type !== "comment")
          return false;
        if (this.indent <= indent)
          return false;
        return start.every((st) => st.type === "newline" || st.type === "space");
      }
      *documentEnd(docEnd) {
        if (this.type !== "doc-mode") {
          if (docEnd.end)
            docEnd.end.push(this.sourceToken);
          else
            docEnd.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
        }
      }
      *lineEnd(token) {
        switch (this.type) {
          case "comma":
          case "doc-start":
          case "doc-end":
          case "flow-seq-end":
          case "flow-map-end":
          case "map-value-ind":
            yield* this.pop();
            yield* this.step();
            break;
          case "newline":
            this.onKeyLine = false;
          // fallthrough
          case "space":
          case "comment":
          default:
            if (token.end)
              token.end.push(this.sourceToken);
            else
              token.end = [this.sourceToken];
            if (this.type === "newline")
              yield* this.pop();
        }
      }
    };
    exports.Parser = Parser;
  }
});

// node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS({
  "node_modules/yaml/dist/public-api.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var errors = require_errors();
    var log = require_log();
    var identity = require_identity();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    function parseOptions(options) {
      const prettyErrors = options.prettyErrors !== false;
      const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter() || null;
      return { lineCounter: lineCounter$1, prettyErrors };
    }
    function parseAllDocuments(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      const docs = Array.from(composer$1.compose(parser$1.parse(source)));
      if (prettyErrors && lineCounter2)
        for (const doc of docs) {
          doc.errors.forEach(errors.prettifyError(source, lineCounter2));
          doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
        }
      if (docs.length > 0)
        return docs;
      return Object.assign([], { empty: true }, composer$1.streamInfo());
    }
    function parseDocument4(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      let doc = null;
      for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
        if (!doc)
          doc = _doc;
        else if (doc.options.logLevel !== "silent") {
          doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
          break;
        }
      }
      if (prettyErrors && lineCounter2) {
        doc.errors.forEach(errors.prettifyError(source, lineCounter2));
        doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
      }
      return doc;
    }
    function parse2(src, reviver, options) {
      let _reviver = void 0;
      if (typeof reviver === "function") {
        _reviver = reviver;
      } else if (options === void 0 && reviver && typeof reviver === "object") {
        options = reviver;
      }
      const doc = parseDocument4(src, options);
      if (!doc)
        return null;
      doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
      if (doc.errors.length > 0) {
        if (doc.options.logLevel !== "silent")
          throw doc.errors[0];
        else
          doc.errors = [];
      }
      return doc.toJS(Object.assign({ reviver: _reviver }, options));
    }
    function stringify(value, replacer, options) {
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
      }
      if (typeof options === "string")
        options = options.length;
      if (typeof options === "number") {
        const indent = Math.round(options);
        options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
      }
      if (value === void 0) {
        const { keepUndefined } = options ?? replacer ?? {};
        if (!keepUndefined)
          return void 0;
      }
      if (identity.isDocument(value) && !_replacer)
        return value.toString(options);
      return new Document.Document(value, _replacer, options).toString(options);
    }
    exports.parse = parse2;
    exports.parseAllDocuments = parseAllDocuments;
    exports.parseDocument = parseDocument4;
    exports.stringify = stringify;
  }
});

// node_modules/yaml/dist/index.js
var require_dist = __commonJS({
  "node_modules/yaml/dist/index.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var Schema = require_Schema();
    var errors = require_errors();
    var Alias = require_Alias();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var cst = require_cst();
    var lexer = require_lexer();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    var publicApi = require_public_api();
    var visit = require_visit();
    exports.Composer = composer.Composer;
    exports.Document = Document.Document;
    exports.Schema = Schema.Schema;
    exports.YAMLError = errors.YAMLError;
    exports.YAMLParseError = errors.YAMLParseError;
    exports.YAMLWarning = errors.YAMLWarning;
    exports.Alias = Alias.Alias;
    exports.isAlias = identity.isAlias;
    exports.isCollection = identity.isCollection;
    exports.isDocument = identity.isDocument;
    exports.isMap = identity.isMap;
    exports.isNode = identity.isNode;
    exports.isPair = identity.isPair;
    exports.isScalar = identity.isScalar;
    exports.isSeq = identity.isSeq;
    exports.Pair = Pair.Pair;
    exports.Scalar = Scalar.Scalar;
    exports.YAMLMap = YAMLMap.YAMLMap;
    exports.YAMLSeq = YAMLSeq.YAMLSeq;
    exports.CST = cst;
    exports.Lexer = lexer.Lexer;
    exports.LineCounter = lineCounter.LineCounter;
    exports.Parser = parser.Parser;
    exports.parse = publicApi.parse;
    exports.parseAllDocuments = publicApi.parseAllDocuments;
    exports.parseDocument = publicApi.parseDocument;
    exports.stringify = publicApi.stringify;
    exports.visit = visit.visit;
    exports.visitAsync = visit.visitAsync;
  }
});

// src/server/main.ts
import fs4 from "node:fs";
import http from "node:http";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// test/fixtures/c4-device-automations.json
var c4_device_automations_default = [
  {
    c4_device: "00000000000000000000000000000001",
    b1_targets: [
      "light.light_1"
    ],
    b1_hold: false,
    b1_led: [
      "select.select_1",
      "select.select_2"
    ],
    b1_watch: [],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_action: [],
    b2_targets: [
      "light.light_2",
      "light.light_3",
      "light.light_4",
      "light.light_5"
    ],
    b2_hold: false,
    b2_led: [
      "select.select_3",
      "select.select_4"
    ],
    b2_watch: [],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_action: [],
    b3_targets: [
      "light.light_6"
    ],
    b3_mode: "toggle",
    b3_hold: true,
    b3_led: [
      "select.select_5",
      "select.select_6"
    ],
    b3_watch: [],
    b3_on: "Cyan",
    b3_off: "Magenta",
    b3_night_on: "Off",
    b3_night_off: "Off",
    b3_action: [],
    b4_targets: [
      "light.light_7",
      "light.light_8"
    ],
    b4_mode: "toggle",
    b4_hold: false,
    b4_led: [
      "select.select_7",
      "select.select_8"
    ],
    b4_watch: [],
    b4_on: "Cyan",
    b4_off: "Magenta",
    b4_night_on: "Off",
    b4_night_off: "Off",
    b4_action: [],
    b5_targets: [],
    b5_mode: "room_master",
    b5_hold: false,
    b5_led: [
      "select.select_9",
      "select.select_10",
      "select.select_11",
      "select.select_12"
    ],
    b5_watch: [],
    b5_on: "Cyan",
    b5_off: "Magenta",
    b5_night_on: "Off",
    b5_night_off: "Off",
    b5_action: [],
    b5_double: [
      {
        action: "script.script_1",
        target: {
          entity_id: "script.script_2"
        }
      }
    ],
    led_follow: true,
    pressed_colour: "Red",
    led_on_brightness: 100,
    led_off_brightness: 40,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 3,
    night_backlight: true,
    night_backlight_level: 5,
    day_backlight_level: 100,
    led_delay: 0.2,
    fault_colour: "Pink",
    tap_response: "instant",
    b5_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "00000000000000000000000000000002",
    b1_watch: [
      "light.light_9"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_9"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000003",
    b1_watch: [
      "light.light_10"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_10"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000004",
    b1_watch: [
      "light.light_11"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_11"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000005",
    b1_targets: [
      "light.light_12"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_7",
      "light.light_8"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_12"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_7",
      "light.light_8"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 4,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000006",
    b1_targets: [
      "light.light_12"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_7",
      "light.light_8"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        alias: "Action 2",
        action: "light.turn_on",
        target: {
          entity_id: "light.light_13"
        },
        data: {
          brightness_pct: "{% if is_state('input_boolean.input_boolean_1', 'on') %}\n  {% set p = states('input_number.input_number_1') | float(0) %}\n  {{ [(p if p > 0 else states('input_number.input_number_2') | float(10)), 1] | max }}\n{% else %}50{% endif %}",
          color_temp_kelvin: "{{ states('input_number.input_number_3') | int(2700) }}"
        }
      }
    ],
    b2_targets: [
      "light.light_12"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_7",
      "light.light_8"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_double: [
      {
        alias: "Action 3",
        action: "light.turn_off",
        target: {
          entity_id: "{{ label_entities('night_dim') | select('match', 'light\\\\.') | select('in', floor_entities('floor_1'))\n   | reject('is_hidden_entity') | list }}"
        }
      }
    ],
    led_match: "all",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 4,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "00000000000000000000000000000007",
    b1_watch: [
      "light.light_6"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_6"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 4,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000008",
    b1_watch: [
      "light.light_14"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        event: "custom_event_1",
        event_data: {
          action: "on"
        }
      }
    ],
    b2_watch: [
      "light.light_14"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_double: [
      {
        event: "custom_event_1",
        event_data: {
          action: "off"
        }
      }
    ],
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "00000000000000000000000000000009",
    b1_targets: [
      "light.light_15"
    ],
    b1_led: [
      "select.select_13",
      "select.select_14"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        action: "light.turn_on",
        target: {
          entity_id: [
            "light.light_15",
            "light.light_16"
          ]
        },
        data: {
          brightness_pct: 100,
          transition: 2
        }
      }
    ],
    b2_targets: [
      "light.light_16"
    ],
    b2_led: [
      "select.select_15",
      "select.select_16"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b3_mode: "room_off",
    b3_led: [
      "select.select_17",
      "select.select_18"
    ],
    b3_on: "Cyan",
    b3_off: "Magenta",
    b3_night_on: "Off",
    b3_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    night_backlight: true,
    night_backlight_level: 5,
    day_backlight_level: 100,
    b3_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "0000000000000000000000000000000a",
    b1_watch: [
      "light.light_15"
    ],
    b1_double: [
      {
        action: "light.turn_on",
        target: {
          entity_id: "light.light_17"
        },
        data: {
          effect: "stop_hue_effect"
        }
      },
      {
        action: "light.turn_on",
        target: {
          entity_id: "light.light_17"
        },
        data: {
          color_temp_kelvin: 2700,
          brightness_pct: 100
        }
      }
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_15"
    ],
    b2_double: [
      {
        action: "light.turn_off",
        target: {
          entity_id: "light.light_17"
        }
      }
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "0000000000000000000000000000000b",
    b1_watch: [
      "light.light_18"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_18"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "0000000000000000000000000000000c",
    b1_targets: [
      "light.light_19"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_19"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000000d",
    b1_targets: [
      "light.light_26"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_27",
      "light.light_28"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_26"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_27",
      "light.light_28"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000000e",
    b1_targets: [
      "light.light_29"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_30",
      "light.light_31"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_29"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_30",
      "light.light_31"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000000f",
    b1_watch: [
      "light.light_32"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_32"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000010",
    b1_watch: [
      "light.light_33"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_33"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "00000000000000000000000000000011",
    b1_watch: [
      "light.light_34"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        action: "light.turn_on",
        target: {
          entity_id: "light.light_33"
        }
      }
    ],
    b2_watch: [
      "light.light_34"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_double: [
      {
        action: "light.turn_off",
        target: {
          entity_id: "light.light_33"
        }
      }
    ],
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "00000000000000000000000000000012",
    b1_watch: [
      "light.light_35"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_35"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000013",
    b1_targets: [
      "light.light_36"
    ],
    b1_mode: "on",
    b1_double: [
      {
        action: "fan.turn_on",
        target: {
          entity_id: "fan.fan_1"
        },
        data: {
          percentage: "{{ states('input_number.input_number_4') | int(17) }}"
        }
      }
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_36"
    ],
    b2_mode: "off",
    b2_double: [
      {
        action: "fan.turn_off",
        target: {
          entity_id: "fan.fan_1"
        }
      }
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ]
  },
  {
    c4_device: "00000000000000000000000000000014",
    b1_action: [
      {
        if: [
          {
            condition: "state",
            entity_id: "fan.fan_1",
            state: "on"
          }
        ],
        then: [
          {
            action: "fan.increase_speed",
            target: {
              entity_id: "fan.fan_1"
            }
          }
        ],
        else: [
          {
            action: "fan.turn_on",
            target: {
              entity_id: "fan.fan_1"
            },
            data: {
              percentage: "{{ states('input_number.input_number_4') | int(17) }}"
            }
          }
        ]
      }
    ],
    b1_hold: false,
    b1_watch: [
      "fan.fan_1"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_action: [
      {
        action: "fan.turn_off",
        target: {
          entity_id: "fan.fan_1"
        }
      }
    ],
    b2_hold: false,
    b2_watch: [
      "fan.fan_1"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000015",
    b1_targets: [
      "light.light_36"
    ],
    b1_mode: "on",
    b1_double: [
      {
        action: "input_boolean.turn_off",
        target: {
          entity_id: "input_boolean.input_boolean_2"
        }
      },
      {
        action: "timer.cancel",
        target: {
          entity_id: "timer.timer_1"
        }
      },
      {
        action: "light.turn_on",
        target: {
          entity_id: [
            "light.light_37",
            "light.light_38",
            "light.light_39"
          ]
        }
      }
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_36"
    ],
    b2_mode: "off",
    b2_double: [
      {
        action: "script.script_4",
        target: {
          entity_id: "script.script_5"
        }
      },
      {
        action: "timer.cancel",
        target: {
          entity_id: "timer.timer_1"
        }
      },
      {
        action: "script.script_1",
        target: {
          entity_id: "script.script_6"
        },
        data: {
          variables: {
            effect: "Off",
            fade: 2
          }
        }
      },
      {
        action: "light.turn_off",
        target: {
          entity_id: [
            "light.light_37",
            "light.light_38"
          ]
        }
      }
    ],
    b2_triple: [
      {
        action: "input_boolean.turn_on",
        target: {
          entity_id: "input_boolean.input_boolean_2"
        }
      },
      {
        action: "script.script_4",
        target: {
          entity_id: "script.script_5"
        }
      },
      {
        action: "timer.cancel",
        target: {
          entity_id: "timer.timer_1"
        }
      },
      {
        action: "script.script_1",
        target: {
          entity_id: "script.script_6"
        },
        data: {
          variables: {
            effect: "Off",
            fade: 2
          }
        }
      },
      {
        action: "light.turn_off",
        target: {
          entity_id: [
            "light.light_37",
            "light.light_38"
          ]
        }
      }
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "00000000000000000000000000000016",
    b1_targets: [
      "light.light_40"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_40"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_40"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_40"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000017",
    b1_targets: [
      "light.light_40"
    ],
    b1_mode: "on",
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_40"
    ],
    b2_mode: "off",
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000018",
    b1_targets: [
      "light.light_19"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_19"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000019",
    b1_targets: [
      "light.light_19"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_19"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_20",
      "light.light_21",
      "light.light_22",
      "light.light_23",
      "light.light_24",
      "light.light_25"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000001a",
    b1_targets: [
      "light.light_41"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_42",
      "light.light_43"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_41"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_42",
      "light.light_43"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000001b",
    b1_watch: [
      "light.light_44"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        action: "light.turn_on",
        target: {
          entity_id: "light.light_45"
        }
      }
    ],
    b2_watch: [
      "light.light_44"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_double: [
      {
        action: "light.turn_off",
        target: {
          entity_id: "light.light_45"
        }
      }
    ],
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "0000000000000000000000000000001c",
    b1_watch: [
      "light.light_45"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_45"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "0000000000000000000000000000001d",
    b1_targets: [
      "light.light_46"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_47",
      "light.light_48"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_46"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_47",
      "light.light_48"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000001e",
    b1_targets: [
      "light.light_46"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_47",
      "light.light_48"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_46"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_47",
      "light.light_48"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "0000000000000000000000000000001f",
    b1_watch: [
      "light.light_49"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_49"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000020",
    b1_targets: [
      "light.light_49"
    ],
    b1_mode: "on",
    b1_watch: [
      "light.light_49"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_targets: [
      "light.light_49"
    ],
    b2_mode: "off",
    b2_watch: [
      "light.light_49"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000021",
    b1_watch: [
      "light.light_50"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_50"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7,
    b2_triple: [
      {
        alias: "Action 1",
        action: "script.script_3",
        data: {
          keypad: "{{ dev }}",
          lights: "{{ tgt_lights | default([]) }}"
        }
      }
    ],
    tap_response: "instant"
  },
  {
    c4_device: "00000000000000000000000000000022",
    b1_watch: [
      "light.light_51"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b1_double: [
      {
        action: "light.turn_on",
        target: {
          entity_id: "light.light_52"
        }
      }
    ],
    b2_watch: [
      "light.light_51"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    b2_double: [
      {
        action: "light.turn_off",
        target: {
          entity_id: "light.light_52"
        }
      }
    ],
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  },
  {
    c4_device: "00000000000000000000000000000023",
    b1_watch: [
      "light.light_52"
    ],
    b1_on: "Cyan",
    b1_off: "Magenta",
    b1_night_on: "Red",
    b1_night_off: "Red",
    b2_watch: [
      "light.light_52"
    ],
    b2_on: "Cyan",
    b2_off: "Magenta",
    b2_night_on: "Off",
    b2_night_off: "Off",
    led_follow: false,
    led_on_brightness: 75,
    led_off_brightness: 15,
    night_enabled: true,
    night_start: "21:00:00",
    night_end: "07:00:00",
    night_needs_dark: false,
    night_brightness: 7
  }
];

// src/model/catalogue.ts
var import_yaml = __toESM(require_dist(), 1);
var INPUT_TAG = { tag: "!input", resolve: (value) => ({ __input: value }), identify: () => false };
function readCatalogue(blueprintYaml) {
  const doc = (0, import_yaml.parseDocument)(blueprintYaml, { customTags: [INPUT_TAG], uniqueKeys: true });
  if (doc.errors.length) throw new Error(`blueprint: ${doc.errors.map((e) => e.message).join("; ")}`);
  const top = doc.toJS().blueprint?.input;
  if (!top) throw new Error("blueprint: no inputs");
  const inputs = /* @__PURE__ */ new Map();
  const sections = [];
  const add = (key, d, section) => {
    if (inputs.has(key)) throw new Error(`blueprint: input ${key} is declared twice`);
    const [selectorKind, selector] = Object.entries(d.selector ?? {})[0] ?? ["", {}];
    inputs.set(key, {
      key,
      section,
      name: d.name ?? key,
      description: d.description?.trim() ?? "",
      default: d.default,
      selectorKind,
      selector: selector ?? {}
    });
  };
  for (const [key, d] of Object.entries(top)) {
    if (d.input && !d.selector) {
      sections.push({ key, name: d.name ?? key, inputs: Object.keys(d.input) });
      for (const [k2, inner] of Object.entries(d.input)) add(k2, inner, key);
    } else {
      sections.push({ key: "", name: "", inputs: [key] });
      add(key, d, "");
    }
  }
  return { inputs, sections };
}

// src/model/z2m-status.ts
function compareVersions(a, b) {
  const p = (v) => {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-rc\.?(\d+))?$/.exec(v);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === void 0 ? Number.POSITIVE_INFINITY : Number(m[4])] : void 0;
  };
  const x = p(a);
  const y = p(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// src/model/getting-started.ts
var GUIDE = "https://github.com/home-controls/control4-studio/blob/main/control4_studio/DOCS.md#getting-started";
var MENUS_NEED = "0.5.0";
var plural = (n, one2, many = `${one2}s`) => `${n} ${n === 1 ? one2 : many}`;
var listed = (names2) => names2.length < 2 ? names2.join("") : `${names2.slice(0, -1).join(", ")} and ${names2[names2.length - 1]}`;
var some = (names2, few = 3) => names2.length > few ? `${names2.slice(0, few).join(", ")} and ${names2.length - few} more` : listed(names2);
var guide = (label = "How, in the guide") => ({ kind: "guide", label, href: GUIDE });
function mqttStep(f) {
  const base = {
    id: "mqtt",
    title: "Home Assistant's MQTT integration",
    about: "Zigbee2MQTT's devices reach Home Assistant through it, and Studio finds Zigbee2MQTT and puts control4-z2m on it through it."
  };
  if (f.mqtt.ok) return { ...base, state: "done", summary: "Studio can use it", items: [] };
  const text2 = `Studio can't use MQTT through Home Assistant${f.mqtt.why ? ` (${f.mqtt.why.replace(/[.\s]+$/, "")})` : ""}. Add Home Assistant's MQTT integration, on the broker Zigbee2MQTT uses.`;
  return { ...base, state: "todo", summary: "Studio can't use it", items: [{ key: "mqtt", text: text2, optional: false, fix: guide() }] };
}
function zigbee2mqttStep(f) {
  const base = {
    id: "zigbee2mqtt",
    title: "Zigbee2MQTT",
    about: "Your Control4 devices are paired to Zigbee2MQTT. Studio looks for every instance of it on the broker."
  };
  if (!f.mqtt.ok) return { ...base, state: "waiting", summary: "Studio looks for it through MQTT, once that works", items: [] };
  const names2 = f.instances.map((i) => i.base);
  if (names2.length)
    return { ...base, state: "done", summary: names2.length === 1 ? `found: ${names2[0]}` : `${names2.length} instances found: ${some(names2)}`, items: [] };
  const text2 = "No Zigbee2MQTT instance has shown itself on Home Assistant's MQTT broker. Check that Zigbee2MQTT is running, and that it uses the same broker as Home Assistant's MQTT integration.";
  return { ...base, state: "todo", summary: "none found", items: [{ key: "zigbee2mqtt", text: text2, optional: false, fix: guide() }] };
}
function placed(f) {
  const only = f.instances.length === 1 ? f.instances[0].base : null;
  return (d) => d.base ?? only;
}
function control4Step(f) {
  const base = {
    id: "control4-z2m",
    title: "control4-z2m on Zigbee2MQTT",
    about: "control4-z2m is what lets Zigbee2MQTT talk to Control4 devices. It gives each one the Control4 events entity its automation hears button presses through."
  };
  if (!f.mqtt.ok || !f.instances.length) return { ...base, state: "waiting", summary: "once Zigbee2MQTT is found", items: [] };
  const at = placed(f);
  const running = f.instances.filter((i) => i.version !== void 0);
  const latest = f.latest;
  const tab = { kind: "tab", label: "Open the Zigbee2MQTT tab" };
  const put = (i, install, atLeast) => latest && !(atLeast && compareVersions(latest.version, atLeast) < 0) ? { kind: "control4-z2m", label: install ? `Install control4-z2m ${latest.tag}` : `Update to ${latest.tag}`, tag: latest.tag, base: i.base, install } : tab;
  const items = [];
  for (const i of f.instances) {
    const key = `control4-z2m:${i.base}`;
    const here2 = f.devices.filter((d) => at(d) === i.base);
    const menus = here2.some((d) => d.remote) || f.devices.some((d) => d.remote && at(d) === null);
    if (i.version === void 0) {
      const optional = running.length > 0 && here2.length === 0;
      const needs = optional ? " It needs it only if it has Control4 devices: they show here once it does." : here2.length ? ` ${plural(here2.length, "Control4 device")} on it ${here2.length === 1 ? "needs" : "need"} it.` : "";
      if (i.externalJs === false)
        items.push({
          key,
          optional,
          text: `${i.base} has no control4-z2m, and its external JS is off, so Studio can't install it.${needs} Turn on advanced.enable_external_js in its Zigbee2MQTT settings; Studio can install it then.`,
          fix: guide()
        });
      else items.push({ key, optional, text: `${i.base} has no control4-z2m yet.${needs}`, fix: put(i, true) });
    } else if (i.problems.length) {
      items.push({
        key,
        optional: false,
        text: `control4-z2m on ${i.base} reports ${i.problems.length === 1 ? "a problem" : "problems"}: ${i.problems.join(", ")}. Put a release on it again.`,
        fix: put(i, false)
      });
    } else if (menus && i.version !== "dev" && compareVersions(i.version, MENUS_NEED) < 0) {
      items.push({
        key,
        optional: false,
        text: `${i.base} runs control4-z2m ${i.version}. The menus on a remote's screen need ${MENUS_NEED} or later.`,
        fix: put(i, false, MENUS_NEED)
      });
    }
  }
  const todo = items.filter((x) => !x.optional);
  if (todo.length) {
    const summary2 = !running.length ? "not installed yet" : todo.length === 1 ? `${todo[0].key.slice("control4-z2m:".length)} needs attention` : `${todo.length} instances need attention`;
    return { ...base, state: "todo", summary: summary2, items: [...todo, ...items.filter((x) => x.optional)] };
  }
  const summary = running.length < f.instances.length ? `on ${running.length} of ${f.instances.length} instances` : running.length === 1 ? `${running[0].version === "dev" ? "built from source" : running[0].version}, on ${running[0].base}` : `on all ${running.length} instances`;
  return { ...base, state: "done", summary, items };
}
var BLUEPRINTS = [
  { name: "c4_device", makes: "Every wall device's automation is made from it.", onlyFor: "Only wall devices need it: optional until you have one." },
  { name: "c4_remote", makes: "Every remote's automation is made from it.", onlyFor: "Only an SR250 or SR260 remote needs it: optional until you have one." },
  {
    name: "c4_kp_led_notify",
    makes: "Every LED alert is made from it.",
    onlyFor: "Only LED alerts need it: optional until you add one, and a device's page offers it then."
  }
];
function blueprintsStep(f) {
  const base = {
    id: "blueprints",
    title: "Studio's blueprints in Home Assistant",
    about: "Studio saves ordinary Home Assistant automations, made from blueprints it brings with it. Home Assistant needs the same copies Studio was built with."
  };
  const remotes = f.devices.filter((d) => d.remote).length;
  const wall = f.devices.length - remotes;
  const needed = { c4_device: wall > 0 || remotes === 0, c4_remote: remotes > 0, c4_kp_led_notify: f.alerts > 0 };
  const items = [];
  for (const { name, makes, onlyFor } of BLUEPRINTS) {
    const b = f.blueprints[name];
    const key = `blueprint:${name}`;
    const optional = !needed[name];
    if (b.state === "missing")
      items.push({
        key,
        optional,
        text: `Home Assistant doesn't have the ${name} blueprint yet. ${optional ? onlyFor : makes}`,
        fix: { kind: "blueprint", label: `Install ${name}`, blueprint: name, replaces: false }
      });
    else if (b.state === "differs")
      items.push({
        key,
        optional,
        text: `Home Assistant's ${name} blueprint is not the copy Studio was built with${b.differs ? `: it ${b.differs}` : ""}. Studio edits the inputs its own copy has; the automations run on Home Assistant's.${optional ? " Nothing uses it yet." : ""}`,
        fix: { kind: "blueprint", label: "Install Studio's copy", blueprint: name, replaces: true }
      });
    else if (b.state === "unread")
      items.push({
        key,
        optional: true,
        text: `Home Assistant has a ${name} blueprint that Studio can't read, so it can't check that it is its own copy.`,
        fix: { kind: "blueprint", label: "Install Studio's copy", blueprint: name, replaces: true }
      });
  }
  const todo = items.filter((x) => !x.optional);
  const nameOf = (x) => x.key.slice("blueprint:".length);
  if (todo.length) {
    const missing = todo.filter((x) => f.blueprints[nameOf(x)].state === "missing").map(nameOf);
    const other = todo.filter((x) => !missing.includes(nameOf(x))).map(nameOf);
    const summary2 = [
      missing.length ? `${listed(missing)} ${missing.length === 1 ? "isn't" : "aren't"} installed` : "",
      other.length ? `${listed(other)} ${other.length === 1 ? "differs" : "differ"} from Studio's` : ""
    ].filter(Boolean).join("; ");
    return { ...base, state: "todo", summary: summary2, items: [...todo, ...items.filter((x) => x.optional)] };
  }
  const same4 = BLUEPRINTS.map((b) => b.name).filter((n) => f.blueprints[n].state === "same");
  const summary = same4.length ? `${listed(same4)} ${same4.length === 1 ? "is Studio's copy" : "are Studio's copies"}` : "nothing the house needs is missing";
  return { ...base, state: "done", summary, items };
}
function devicesStep(f) {
  const base = {
    id: "devices",
    title: "Your Control4 devices in Home Assistant",
    about: "Each Control4 device paired to Zigbee2MQTT shows in Home Assistant, with a Control4 events entity that says which button was pressed."
  };
  if (!f.devices.length) {
    const running = f.instances.filter((i) => i.version !== void 0).map((i) => i.base);
    if (!running.length) return { ...base, state: "waiting", summary: "they show once control4-z2m is on their Zigbee2MQTT", items: [] };
    const text3 = `No Control4 device has reached Home Assistant yet. Pair your devices in Zigbee2MQTT, on an instance with control4-z2m (${some(running)}), with Zigbee2MQTT's Home Assistant integration turned on. Each one shows here as soon as Home Assistant has it.`;
    return { ...base, state: "todo", summary: "none found yet", items: [{ key: "devices", text: text3, optional: false, fix: guide() }] };
  }
  const without = f.devices.filter((d) => !d.events);
  if (!without.length) return { ...base, state: "done", summary: `${f.devices.length} found, each with its Control4 events entity`, items: [] };
  const names2 = some(without.map((d) => d.name));
  const text2 = `${without.length === 1 ? `${names2} has` : `${without.length} devices have`} no Control4 events entity, so ${without.length === 1 ? "its" : "their"} buttons can't run an automation${without.length === 1 ? "" : `: ${names2}`}. Update control4-z2m on ${without.length === 1 ? "its" : "their"} Zigbee2MQTT instance, and check that Zigbee2MQTT's Home Assistant integration is on.`;
  return {
    ...base,
    state: "todo",
    summary: `${plural(without.length, "device")} without ${without.length === 1 ? "its" : "their"} Control4 events entity`,
    items: [{ key: "events", text: text2, optional: false, fix: { kind: "show", label: "Show what needs attention", filter: "problems" } }]
  };
}
function firstStep(f) {
  const base = {
    id: "first",
    title: "A first device set up",
    about: "Pick a device in the list, click a button on its drawing, choose what it does, and save. Studio writes its automation."
  };
  const n = f.devices.length;
  if (!n) return { ...base, state: "waiting", summary: "once a device is found", items: [] };
  const unset = f.devices.filter((d) => !d.setUp).length;
  if (unset === n) {
    const text3 = `${n === 1 ? "Your device isn't" : `None of your ${n} devices is`} set up yet. Pick ${n === 1 ? "it" : "one"} in the list below, click a button on its drawing, choose what it does, and save.`;
    return { ...base, state: "todo", summary: "none yet", items: [{ key: "first", text: text3, optional: false }] };
  }
  if (!unset) return { ...base, state: "done", summary: n === 1 ? "your device is set up" : `all ${n} are set up`, items: [] };
  const text2 = `${plural(unset, "device")} ${unset === 1 ? "isn't" : "aren't"} set up yet. ${unset === 1 ? "It waits" : "They wait"} under Not set up until you get to ${unset === 1 ? "it" : "them"}.`;
  return {
    ...base,
    state: "done",
    summary: `${n - unset} of ${n} are set up`,
    items: [{ key: "unset", text: text2, optional: true, fix: { kind: "show", label: unset === 1 ? "Show it" : "Show them", filter: "unset" } }]
  };
}
function gettingStarted(f) {
  const steps2 = [mqttStep(f), zigbee2mqttStep(f), control4Step(f), blueprintsStep(f), devicesStep(f), firstStep(f)];
  return {
    steps: steps2,
    left: steps2.filter((s) => s.state !== "done").length,
    next: steps2.find((s) => s.state === "todo")?.id ?? null,
    missing: steps2.filter((s) => s.state === "todo").flatMap((s) => s.items.filter((x) => !x.optional).map((x) => x.key))
  };
}

// src/model/keycaps.ts
function numberingOf(raw) {
  return raw === "slots" || raw === "fitted" ? raw : "pairs";
}
function parsePositions(raw) {
  if (raw === void 0 || raw === null || String(raw).trim() === "") return void 0;
  const positions = String(raw).split(/[\s,;]+/).filter(Boolean).map(Number);
  if (!positions.length || positions.some((n) => !Number.isInteger(n) || n < 1 || n > 7)) return void 0;
  return [...new Set(positions)].sort((a, b) => a - b);
}
var layoutText = (positions) => positions.join(", ");
function buttonAt(position, positions, numbering) {
  const wire = position - 1;
  if (numbering === "fitted") return positions.indexOf(position) + 1;
  return numbering === "pairs" ? (wire >> 1) + 1 : wire + 1;
}
function capsOf(positions, numbering) {
  const split = positions.includes(6) && positions.includes(7);
  if (positions.includes(7) && !split) return void 0;
  if (positions[0] !== 1) return void 0;
  const rows = positions.filter((p) => p <= (split ? 5 : 6));
  const caps = [];
  for (const [i, p] of rows.entries()) {
    const end = i + 1 < rows.length ? rows[i + 1] : split ? 6 : 7;
    const height = end - p;
    if (height < 1 || height > 3) return void 0;
    caps.push({ position: p, height, row: p, button: buttonAt(p, positions, numbering) });
  }
  if (split) {
    caps.push({ position: 6, height: 1, row: 6, split: "left", button: buttonAt(6, positions, numbering) });
    caps.push({ position: 7, height: 1, row: 6, split: "right", button: buttonAt(7, positions, numbering) });
  }
  return caps;
}
var ALL_LAYOUTS = (() => {
  const out = [];
  const compose = (units, start, acc) => {
    if (units === 0) {
      out.push(acc);
      return;
    }
    for (const h of [1, 2, 3]) if (h <= units) compose(units - h, start + h, [...acc, start]);
  };
  const six = [];
  const five = [];
  compose(6, 1, []);
  six.push(...out.splice(0));
  compose(5, 1, []);
  five.push(...out.splice(0).map((p) => [...p, 6, 7]));
  return [...six, ...five].sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
})();
function sharedNumbers(caps) {
  const seen = /* @__PURE__ */ new Map();
  for (const c of caps) seen.set(c.button, (seen.get(c.button) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([b]) => b);
}
function buttonOfEvent(name) {
  const named = { top: 1, bottom: 2, high: 2, medium_high: 3, medium_low: 4, low: 5, off: 6, outlet_1: 1, outlet_2: 2 };
  if (typeof name !== "string") return 0;
  if (named[name]) return named[name];
  const m = /^button_([0-9]+)$/.exec(name);
  return m ? Number(m[1]) : 0;
}

// src/model/profiles.ts
var PADDLE = ["Top", "Bottom"];
var PROFILES = {
  "C4-DIM1-Z": { model: "C4-DIM1-Z", name: "In-wall dimmer", kind: "paddle", buttons: PADDLE, leds: true },
  "C4-APD120": { model: "C4-APD120", name: "Adaptive phase dimmer", kind: "paddle", buttons: PADDLE, leds: true },
  "C4-FPD120": { model: "C4-FPD120", name: "Forward phase dimmer", kind: "paddle", buttons: PADDLE, leds: true },
  "C4-SW120277": { model: "C4-SW120277", name: "Switch", kind: "paddle", buttons: PADDLE, leds: true },
  "C4-FS1-Z": { model: "C4-FS1-Z", name: "Fireplace switch", kind: "paddle", buttons: PADDLE, leds: false },
  "C4-KP2-Z": { model: "C4-KP2-Z", name: "2-button keypad", kind: "keypad", buttons: ["Button 1", "Button 2"], leds: true },
  "C4-KP3-Z": { model: "C4-KP3-Z", name: "3-button keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true },
  "C4-KP6-Z": {
    model: "C4-KP6-Z",
    name: "6-button keypad",
    kind: "keypad",
    buttons: ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5", "Button 6"],
    leds: true
  },
  "C4-KC120277": { model: "C4-KC120277", name: "Configurable keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true },
  "C4-KD120": { model: "C4-KD120", name: "Keypad dimmer", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true },
  "C4-4SF120": {
    model: "C4-4SF120",
    name: "Fan controller",
    kind: "fan",
    buttons: ["Top", "High", "Medium high", "Medium low", "Low", "Off"],
    leds: false
  },
  "LOZ-5S1-W": { model: "LOZ-5S1-W", name: "Switched outlet", kind: "outlet", buttons: ["Outlet 1", "Outlet 2"], leds: false },
  "LOZ-5D1-W": { model: "LOZ-5D1-W", name: "Dimmable outlet", kind: "outlet", buttons: ["Outlet 1", "Outlet 2"], leds: false },
  "C4-V-ROSW120": { model: "C4-V-ROSW120", name: "Switched receptacle", kind: "outlet", buttons: ["Button"], leds: false }
};
var KEEPS_OWN_LOAD = /* @__PURE__ */ new Set(["C4-DIM1-Z", "C4-APD120", "C4-FPD120", "C4-SW120277", "C4-KD120"]);
var HALVES_HAVE_BEHAVIOUR = /* @__PURE__ */ new Set(["C4-APD120", "C4-FPD120", "C4-SW120277"]);
var POSITIONS_HAVE_BEHAVIOUR = /* @__PURE__ */ new Set(["C4-KD120"]);
var HAS_KEYCAPS = /* @__PURE__ */ new Set(["C4-KC120277", "C4-KD120"]);
function profileOf(modelId) {
  return modelId ? PROFILES[modelId] : void 0;
}
function keypadButtons(profile, usedButtons) {
  if (!HAS_KEYCAPS.has(profile.model)) return profile.buttons;
  const n = Math.min(6, Math.max(3, ...usedButtons));
  return Array.from({ length: n }, (_, i) => `Button ${i + 1}`);
}
var k = (key, label, button) => button ? { key, label, button } : { key, label };
function remoteRows(sr260) {
  return [
    [k("room_off", "Room Off"), k("watch", "Watch"), k("control4", "Control4"), k("listen", "Listen"), k("list", "List")],
    ...sr260 ? [[k("i", "I"), k("ii", "II"), k("iii", "III")]] : [],
    [k("guide", "Guide"), k("page_up", "Page Up"), k("page_down", "Page Down"), k("prev", "Prev")],
    [k("volume_up", "Vol +"), k("up", "Up"), k("channel_up", "Ch +")],
    [k("left", "Left"), k("select", "OK"), k("right", "Right")],
    [k("volume_down", "Vol \u2212"), k("down", "Down"), k("channel_down", "Ch \u2212")],
    [sr260 ? k("mute", "Mute", "volume_mute") : k("mute", "Mute"), k("info", "Info"), k("menu", "Menu"), k("cancel", "Cancel")],
    [
      sr260 ? k("rewind", "Reverse", "reverse") : k("rewind", "Rewind"),
      k("dvr", "DVR"),
      sr260 ? k("fast_forward", "Forward", "forward") : k("fast_forward", "Fast Forward")
    ],
    [k("skip_back", "Skip Back"), k("play", "Play"), k("skip_forward", "Skip Forward")],
    [k("record", "Record"), k("pause", "Pause"), k("stop", "Stop")],
    [k("red", "Red"), k("green", "Green"), k("yellow", "Yellow"), k("blue", "Blue")],
    [k("digit_1", "1"), k("digit_2", "2"), k("digit_3", "3")],
    [k("digit_4", "4"), k("digit_5", "5"), k("digit_6", "6")],
    [k("digit_7", "7"), k("digit_8", "8"), k("digit_9", "9")],
    [k("star", "*"), k("digit_0", "0"), k("hash", "#")]
  ];
}
var REMOTE_PROFILES = {
  "C4-SR250B": { model: "C4-SR250B", name: "SR250 remote", kind: "remote", rows: remoteRows(false), textColour: false },
  "C4-SR260": { model: "C4-SR260", name: "SR260 remote", kind: "remote", rows: remoteRows(true), textColour: true }
};
function remoteProfileOf(modelId) {
  return modelId && modelId in REMOTE_PROFILES ? REMOTE_PROFILES[modelId] : void 0;
}
function remoteKeys(profile) {
  return profile.rows.flat();
}
var PALETTE = {
  Off: "#000000",
  White: "#ffffff",
  "Warm White": "#ff8f3f",
  Red: "#ff0000",
  Orange: "#ff5a00",
  Amber: "#ffbf00",
  Yellow: "#ffff00",
  Lime: "#80ff00",
  Green: "#00ff00",
  Teal: "#00ff80",
  Cyan: "#00ffff",
  Blue: "#0000ff",
  Purple: "#8000ff",
  Magenta: "#ff00ff",
  Pink: "#ff2080"
};

// src/model/remote-config.ts
var import_yaml2 = __toESM(require_dist(), 1);
var VOLUME_KEYS = { volume_up: "volume_up", volume_down: "volume_down", mute: "volume_mute" };
var REMOTE_INPUT = "remote";
var isRecord = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function readRemoteRules(blueprintYaml) {
  const catalogue2 = readCatalogue(blueprintYaml);
  const doc = (0, import_yaml2.parseDocument)(blueprintYaml, { customTags: [INPUT_TAG], uniqueKeys: true });
  const v = doc.toJS().variables ?? {};
  const table = (name) => {
    if (!isRecord(v[name])) throw new Error(`c4_remote: no ${name} table in its variables`);
    return v[name];
  };
  const strings2 = (name, x) => {
    if (!isRecord(x) || !Object.values(x).every((s) => typeof s === "string")) throw new Error(`c4_remote: ${name} is not a table of text`);
    return x;
  };
  const presets = Object.fromEntries(Object.entries(table("presets")).map(([p, cmds]) => [p, strings2(`presets.${p}`, cmds)]));
  if (!Array.isArray(v.repeat_keys) || !v.repeat_keys.every((x) => typeof x === "string")) throw new Error("c4_remote: repeat_keys is not a list of keys");
  return {
    catalogue: catalogue2,
    presets,
    repeatKeys: v.repeat_keys,
    transportKeys: strings2("transport_keys", table("transport_keys")),
    renamed: strings2("renamed", table("renamed"))
  };
}
var MENU_FIELDS = {
  key: "key",
  title: "title",
  kind: "kind",
  player: "player",
  exclude: "exclude",
  entities: "entities",
  follow_room: "followRoom",
  areas: "areas",
  action_first: "actionFirst"
};
function menuInput(input) {
  const m = /^menu_(\d+)_(.+)$/.exec(input);
  return m ? { n: Number(m[1]), field: m[2] } : void 0;
}
function menuShape(catalogue2) {
  const keys = [...catalogue2.inputs.keys()];
  return { menus: keys.filter((k2) => /^menu_\d+_key$/.test(k2)).length, items: keys.filter((k2) => /^menu_1_item_\d+$/.test(k2)).length };
}
function remoteKeyNames(catalogue2) {
  return [...catalogue2.inputs.keys()].filter((k2) => k2.endsWith("_command") && catalogue2.inputs.has(`${k2.slice(0, -"_command".length)}_action`)).map((k2) => k2.slice(0, -"_command".length));
}
function keyOf(input, keys) {
  const m = /^(.+)_(command|action)$/.exec(input);
  return m && keys.has(m[1]) ? m[1] : void 0;
}
function effective(inputs, input) {
  return input.key in inputs ? inputs[input.key] : input.default;
}
function readRemoteConfig(inputs, rules) {
  const { catalogue: catalogue2 } = rules;
  const value = (key) => {
    const input = catalogue2.inputs.get(key);
    return structuredClone(input ? effective(inputs, input) : inputs[key]);
  };
  const names2 = remoteKeyNames(catalogue2);
  const keySet = new Set(names2);
  const keys = {};
  for (const key of names2) {
    const command = value(`${key}_command`);
    const action = value(`${key}_action`);
    keys[key] = {
      command: command === void 0 || command === null ? "" : String(command),
      action: Array.isArray(action) && action.length === 0 ? { kind: "none" } : { kind: "yaml", value: action }
    };
  }
  const shape = menuShape(catalogue2);
  const menus = Array.from({ length: shape.menus }, (_, i) => {
    const f = (field) => value(`menu_${i + 1}_${field}`);
    const list3 = (x) => Array.isArray(x) ? x.map(String) : typeof x === "string" && x ? [x] : [];
    return {
      key: String(f("key") ?? "none"),
      title: String(f("title") ?? ""),
      kind: String(f("kind") ?? "custom"),
      items: Array.from({ length: shape.items }, (_2, j) => {
        const label = f(`item_${j + 1}`);
        const action = f(`action_${j + 1}`);
        return {
          label: label === void 0 || label === null ? "" : String(label),
          action: Array.isArray(action) && action.length === 0 ? { kind: "none" } : { kind: "yaml", value: action }
        };
      }),
      player: f("player") ?? [],
      exclude: String(f("exclude") ?? ""),
      entities: list3(f("entities")),
      followRoom: f("follow_room") === true,
      areas: list3(f("areas")),
      actionFirst: f("action_first") === true
    };
  });
  const settings = {};
  for (const input of catalogue2.inputs.values())
    if (input.key !== REMOTE_INPUT && keyOf(input.key, keySet) === void 0 && !menuInput(input.key)) settings[input.key] = value(input.key);
  return { remote: value(REMOTE_INPUT) ?? null, keys, menus, settings };
}
function writeRemoteConfig(config, base, rules) {
  const { catalogue: catalogue2 } = rules;
  const out = structuredClone(base);
  const keySet = new Set(remoteKeyNames(catalogue2));
  for (const input of catalogue2.inputs.values()) {
    const was = effective(base, input);
    const put = (next, unchanged = same(next, was)) => {
      if (!unchanged) out[input.key] = structuredClone(next);
    };
    const key = keyOf(input.key, keySet);
    const menu = menuInput(input.key);
    const putText = (next) => put(next, next === (was === void 0 || was === null ? "" : String(was)));
    if (key !== void 0) {
      const k2 = config.keys[key];
      if (!k2) continue;
      if (input.key.endsWith("_command")) putText(k2.command);
      else put(k2.action.kind === "none" ? [] : k2.action.value);
    } else if (menu) {
      const m = config.menus[menu.n - 1];
      if (!m) continue;
      const item = /^(item|action)_(\d+)$/.exec(menu.field);
      if (item) {
        const it = m.items[Number(item[2]) - 1];
        if (!it) continue;
        if (item[1] === "item") putText(it.label);
        else put(it.action.kind === "none" ? [] : it.action.value);
      } else if (menu.field in MENU_FIELDS) {
        const next = m[MENU_FIELDS[menu.field]];
        if (typeof next === "string") putText(next);
        else put(next);
      }
    } else if (input.key === REMOTE_INPUT) put(config.remote);
    else if (input.key in config.settings) put(config.settings[input.key]);
  }
  return out;
}
function entityOf(value) {
  return typeof value === "string" ? value : "";
}

// src/model/automation-steps.ts
var asList = (x) => Array.isArray(x) ? x : x === void 0 || x === null ? [] : [x];
var isObject = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function bodyOf(config) {
  const { id: _id, alias: _alias, description: _description, mode: _mode, max: _max, max_exceeded: _maxExceeded, ...body } = config;
  return JSON.stringify(body);
}
var OTHERWISE = "otherwise";
function callOf(step) {
  const text2 = JSON.stringify(step);
  if (typeof step.enabled === "string") return { service: "template", entities: [], wider: true, data: {}, text: text2 };
  const service = step.action ?? step.service ?? step.service_template;
  if (typeof service === "string") {
    const target = isObject(step.target) ? step.target : {};
    const sent = [step.data, step.data_template].filter((d) => d !== void 0);
    const data = Object.assign({}, ...sent.map((d) => isObject(d) ? d : { template: d }));
    const wide = ["area_id", "device_id", "floor_id", "label_id"];
    return {
      service,
      entities: [target.entity_id, data.entity_id, step.entity_id].filter((e) => e !== void 0),
      // a whole target in a template names who knows what
      wider: wide.some((k2) => k2 in target || k2 in data) || step.target !== void 0 && !isObject(step.target),
      data,
      text: text2
    };
  }
  if (step.stop !== void 0) return { service: "stop", entities: [], wider: false, data: {}, text: text2 };
  if (typeof step.event === "string") return { service: "event", entities: [], wider: false, data: {}, text: text2 };
  if (typeof step.scene === "string") return { service: "scene", entities: [step.scene], wider: false, data: {}, text: text2 };
  if (typeof step.device_id === "string" && typeof step.type === "string" && step.condition === void 0 && step.trigger === void 0)
    return { service: "device", entities: [step.entity_id], wider: true, data: {}, text: text2 };
  return void 0;
}
var NESTED = ["choose", "sequence", "then", "else", "default", "parallel", "repeat"];
function stepsOf(x) {
  return asList(x).flatMap((step) => isObject(step) && step.enabled !== false ? [step, ...NESTED.flatMap((k2) => stepsOf(step[k2]))] : []);
}
var actionsOf = (config) => config.actions ?? config.action;
var isCondition = (step) => typeof step === "string" || isObject(step) && ["condition", "and", "or", "not"].some((k2) => k2 in step);
var conditions = (x) => asList(x).filter((c) => !isObject(c) || c.enabled !== false);
function callsIn(x, when) {
  let under = when;
  return asList(x).flatMap((step) => {
    if (isCondition(step)) {
      under = [...under, ...conditions(step)];
      return [];
    }
    if (!isObject(step) || step.enabled === false) return [];
    const call = callOf(step);
    if (call) return [{ ...call, when: under }];
    const repeat = isObject(step.repeat) ? step.repeat : {};
    const otherwise = [...under, OTHERWISE];
    return [
      ...asList(step.choose).flatMap((o) => isObject(o) ? callsIn(o.sequence, [...under, ...conditions(o.conditions)]) : []),
      ...callsIn(step.default, otherwise),
      ...callsIn(step.then, [...under, ...conditions(step.if)]),
      ...callsIn(step.else, otherwise),
      ...callsIn(step.sequence, under),
      ...asList(step.parallel).flatMap((s) => callsIn(s, under)),
      ...callsIn(repeat.sequence, [...under, ...conditions(repeat.while)])
    ];
  });
}
function callsOf(config) {
  return callsIn(actionsOf(config), conditions(config.conditions ?? config.condition));
}
function triggersOf(config) {
  return asList(config.triggers ?? config.trigger).filter((t) => isObject(t) && t.enabled !== false);
}
function clockSeconds(x) {
  const m = /^(\d+):(\d+)(?::(\d+(?:\.\d+)?))?$/.exec(x.trim());
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : void 0;
}
function secondsOf(x) {
  if (typeof x === "number") return x;
  if (typeof x === "string") return clockSeconds(x);
  if (!isObject(x)) return void 0;
  const each = { days: 86400, hours: 3600, minutes: 60, seconds: 1, milliseconds: 1e-3 };
  const parts = Object.entries(x).map(([k2, v]) => k2 in each && /^\d+(\.\d+)?$/.test(String(v)) ? Number(v) * each[k2] : Number.NaN);
  const sum = parts.reduce((a, b) => a + b, 0);
  return Number.isNaN(sum) ? void 0 : sum;
}
function longestWait(config) {
  const waits2 = [...triggersOf(config).map((t) => t.for), ...stepsOf(actionsOf(config)).map((s) => s.delay)].filter((w) => w !== void 0);
  const each = waits2.map(secondsOf);
  return each.includes(void 0) ? void 0 : Math.max(0, ...each);
}
function withoutCalls(x) {
  if (Array.isArray(x)) return x.map(withoutCalls);
  if (!isObject(x)) return x;
  return callOf(x) ? {} : Object.fromEntries(Object.entries(x).map(([k2, v]) => [k2, NESTED.includes(k2) ? withoutCalls(v) : v]));
}
var SENT_ON = /[\w./-]+\/0x[0-9a-f]{16}\/(?:set|get)\b/gi;
function heardText(config) {
  const { action: _action, actions: _actions, ...rest } = config;
  return bodyOf({ ...rest, actions: withoutCalls(actionsOf(config)) }).replace(SENT_ON, "");
}
var NOT_ENTITIES = /^(?:trigger|repeat|this|wait|loop|value_json)\./;
var KINDS = /* @__PURE__ */ new Set(["action", "service", "trigger", "platform"]);
var DOMAINS = /^(?:alarm_control_panel|automation|binary_sensor|button|calendar|camera|climate|counter|cover|date|datetime|device_tracker|event|fan|group|humidifier|image|input_\w+|lawn_mower|light|lock|media_player|notify|number|person|plant|proximity|remote|scene|schedule|script|select|sensor|siren|sun|switch|tag|text|time|timer|todo|update|vacuum|valve|water_heater|weather|zone)$/;
function entitiesNamed(config) {
  const text2 = JSON.stringify(JSON.parse(bodyOf(config)), (k2, v) => KINDS.has(k2) && typeof v === "string" ? void 0 : v);
  const chains = [...text2.matchAll(/(?<![\w.\])])[a-z_]+(?:\.[a-z0-9_]+)+/g)].map((m) => m[0].replace(/^states\.(?=[a-z_]+\.)/, ""));
  const variables = [config.variables, ...stepsOf(actionsOf(config)).map((s) => s.variables)].flatMap((v) => isObject(v) ? Object.keys(v) : []);
  const isVariable = (c) => variables.some((v) => c.startsWith(`${v}.`) && !DOMAINS.test(v));
  return [...new Set(chains.filter((c) => !NOT_ENTITIES.test(c) && !isVariable(c)).map((c) => c.split(".").slice(0, 2).join(".")))];
}
function valuesOf(config, variable) {
  const sets = [config.variables, ...stepsOf(actionsOf(config)).map((s) => s.variables)];
  return sets.flatMap((v) => isObject(v) && variable in v ? [v[variable]] : []);
}
function variableTexts(config) {
  const steps2 = stepsOf(actionsOf(config));
  const texts = (x) => typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(texts) : isObject(x) ? Object.values(x).flatMap(texts) : [];
  return texts([config.variables, ...steps2.map((s) => s.variables), ...steps2.map((s) => isObject(s.repeat) ? s.repeat.for_each : void 0)]);
}
var ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
var CHOOSES = /^(?:\s*\|\s*(?:select|reject|unique|sort|list)\s*(?:\([^()]*\))?)*$/;
function entitiesOf(x, config, watched, depth = 0) {
  const all = (values) => {
    const each = values.map((v) => entitiesOf(v, config, watched, depth + 1));
    return each.length && each.every((e) => e !== void 0) ? each.flat() : void 0;
  };
  if (depth > 4) return void 0;
  if (Array.isArray(x)) return all(x);
  if (typeof x !== "string") return void 0;
  const template = /^\s*\{\{-?\s*([^{}]*?)\s*-?\}\}\s*$/.exec(x);
  if (!template) {
    const ids = x.split(",").map((e) => e.trim());
    return ids.every((e) => ENTITY.test(e)) ? ids : void 0;
  }
  const [, source, filters] = /^(\[[^[\]]*\]|[\w.]+)(.*)$/s.exec(template[1]) ?? [];
  if (source === void 0 || !CHOOSES.test(filters)) return void 0;
  if (/^trigger\.(?:entity_id|(?:to|from)_state\.entity_id)$/.test(source)) return [...watched];
  if (source === "repeat.item")
    return all(stepsOf(actionsOf(config)).flatMap((s) => isObject(s.repeat) && "for_each" in s.repeat ? [s.repeat.for_each] : []));
  if (source.startsWith("[")) {
    const items = source.slice(1, -1).split(",").map((e) => /^\s*(['"])([^'"]*)\1\s*$/.exec(e)?.[2]);
    return items.every((e) => e !== void 0 && ENTITY.test(e)) ? items : void 0;
  }
  return /^\w+$/.test(source) ? all(valuesOf(config, source)) : void 0;
}

// src/model/remote-migration.ts
var OLDER_REMOTE_BLUEPRINTS = [
  "c4_sr250_color_menus",
  "c4_sr250_media_player",
  "c4_sr250_menu",
  "c4_sr250_now_playing",
  "c4_sr250_room_display",
  "c4_sr260_media_player",
  "c4_sr260_menu_dispatcher",
  "c4_sr260_screen"
];
var OLDER_ONLY = "Set up with the older remote blueprints";
var isRecord2 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var text = (x) => x === void 0 || x === null ? "" : String(x);
var steps = (x) => Array.isArray(x) ? x : isRecord2(x) ? [x] : [];
var entities = (x) => [x].flat().filter((e) => typeof e === "string" && e !== "");
var one = (x) => entities(x)[0] ?? "";
function durationSeconds(x) {
  if (typeof x === "number") return x;
  if (typeof x === "string") return /^\d+$/.test(x.trim()) ? Number(x) : clockSeconds(x);
  if (isRecord2(x)) return Number(x.days ?? 0) * 86400 + Number(x.hours ?? 0) * 3600 + Number(x.minutes ?? 0) * 60 + Number(x.seconds ?? 0);
  return void 0;
}
function targetsAnything(x) {
  return isRecord2(x) && ["entity_id", "device_id", "area_id", "floor_id", "label_id"].some((k2) => entities(x[k2]).length > 0);
}
function triggeredAutomation(action) {
  const s = steps(action);
  if (s.length !== 1 || !isRecord2(s[0])) return void 0;
  const step = s[0];
  if ((step.action ?? step.service) !== "automation.trigger") return void 0;
  const ids = entities(isRecord2(step.target) ? step.target.entity_id : isRecord2(step.data) ? step.data.entity_id : step.entity_id);
  return ids.length === 1 ? ids[0] : void 0;
}
function mentions(action, ids) {
  const json = JSON.stringify(action ?? null);
  return ids.filter((id) => json.includes(`"${id}"`));
}
var commandWant = (command) => text(command).trim() === "" ? { kind: "nothing" } : { kind: "command", command: text(command) };
var actionWant = (action) => steps(action).length ? { kind: "action", action: steps(action) } : { kind: "nothing" };
function sr250MediaPlayer(e) {
  const want = {};
  for (const key of ["up", "down", "left", "right", "select"]) want[key] = commandWant(e[`${key}_command`]);
  want.menu = want.cancel = commandWant(e.menu_command);
  want.control4 = commandWant(e.home_command);
  want.rewind = commandWant(e.rewind_command);
  want.fast_forward = commandWant(e.ff_command);
  const transport = one(e.transport_player);
  const volume = one(e.volume_player);
  for (const key of ["play", "pause", "stop", "skip_forward", "skip_back"]) want[key] = transport ? { kind: "player" } : { kind: "nothing" };
  for (const key of Object.keys(VOLUME_KEYS)) want[key] = volume ? { kind: "player" } : { kind: "nothing" };
  want.room_off = targetsAnything(e.room_off_targets) ? { kind: "action", action: [{ action: "media_player.turn_off", target: e.room_off_targets }] } : { kind: "nothing" };
  for (const key of ["watch", "listen", "list", "guide", "info", "dvr", "record", "red", "green", "yellow", "blue", "channel_up", "channel_down"])
    want[key] = actionWant(e[`on_${key}`]);
  const settings = { remote_target: one(e.nav_remote), volume_target: volume };
  if (transport) Object.assign(settings, { transport: "media_player", transport_player: transport });
  return { want, settings };
}
function sr260MediaPlayer(e) {
  const want = {};
  const commands = { control4: "home_command" };
  for (const key of [
    "up",
    "down",
    "left",
    "right",
    "select",
    "play",
    "pause",
    "stop",
    "skip_forward",
    "skip_back",
    "rewind",
    "fast_forward",
    "record",
    "cancel",
    "menu",
    "info",
    "guide",
    "page_up",
    "page_down",
    "channel_up",
    "channel_down",
    "red",
    "green",
    "yellow",
    "blue",
    "star",
    "hash"
  ])
    commands[key] = `${key}_command`;
  for (const [key, input] of Object.entries(commands)) want[key] = commandWant(e[input]);
  const digits = text(e.digit_command_template);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) want[`digit_${n}`] = commandWant(digits === "" ? "" : digits.replaceAll("{n}", String(n)));
  const volume = one(e.volume_target);
  for (const key of Object.keys(VOLUME_KEYS)) want[key] = volume ? { kind: "player" } : { kind: "nothing" };
  for (const key of ["room_off", "watch", "listen", "list", "i", "ii", "iii", "prev", "dvr"]) want[key] = actionWant(e[`on_${key}`]);
  return { want, settings: { remote_target: one(e.remote_target), volume_target: volume } };
}
function keyInputs(key, want, preset, settings, rules) {
  const given = preset[key] ?? "";
  const transport = settings.transport === "media_player" && key in rules.transportKeys;
  const toPlayer = transport && entityOf(settings.transport_player) !== "" || key in VOLUME_KEYS && entityOf(settings.volume_target) !== "";
  switch (want.kind) {
    case "action":
      return { action: want.action };
    case "command":
      return want.command === given && !transport ? {} : { command: want.command };
    case "player":
      return given === "" || transport ? {} : void 0;
    case "nothing":
      return toPlayer || given !== "" && !transport ? { command: "none" } : {};
  }
}
var SCREEN_FROM = {
  c4_sr260_screen: {
    player: "screen_player",
    playing_color: "playing_color",
    paused_color: "paused_color",
    idle_color: "idle_color",
    dark_entity: "dark_entity",
    night_level: "night_level",
    night_level_entity: "night_level_entity",
    alert_entities: "alert_entities",
    alert_color: "alert_color",
    show_app: "show_app",
    max_length: "max_length",
    pick_return: "pick_return"
  },
  c4_sr250_now_playing: { source_player: "screen_player", max_length: "max_length" },
  c4_sr250_room_display: { room_helper: "room_helper", room_override: "room_name", fallback_room: "fallback_room", max_length: "max_length" },
  c4_sr250_color_menus: { room_helper: "room_helper", now_player: "screen_player" }
};
var SINGLE_ENTITY = /* @__PURE__ */ new Set(["screen_player", "room_helper", "dark_entity", "night_level_entity", "remote_target", "volume_target", "transport_player"]);
var SETTING_NAMES = {
  screen_player: "The screen's player",
  room_helper: "The room helper",
  room_name: "The room name",
  fallback_room: "The fallback room name",
  max_length: "The longest line",
  remote_target: "The remote entity",
  volume_target: "The volume player"
};
var HOLD_CHANGE = "Holding a key repeats only the arrows, volume, channel, page, Reverse and Forward. The other keys act once per press, where the SR260 media player repeated them.";
function planRemoteMove(r) {
  const { rules } = r;
  const left = [];
  const changes2 = [];
  const note = (a, what) => left.push({ automation: a.alias, what });
  const effective4 = (a) => ({ ...structuredClone(r.defaults[a.blueprint] ?? {}), ...structuredClone(a.inputs) });
  const keys = remoteKeys(REMOTE_PROFILES[r.model]).map((k2) => k2.key);
  const labelOf = Object.fromEntries(remoteKeys(REMOTE_PROFILES[r.model]).map((k2) => [k2.key, k2.label]));
  const dispatchers = r.automations.filter((a) => a.blueprint === "c4_sr260_menu_dispatcher");
  const active = r.automations.filter((a) => a.enabled && a.blueprint !== "c4_sr260_menu_dispatcher");
  for (const a of r.automations.filter((x) => !x.enabled && x.blueprint !== "c4_sr260_menu_dispatcher")) note(a, "It is turned off, so it isn't moved.");
  const of = (b) => active.filter((a) => a.blueprint === b);
  const want = {};
  const settings = {};
  const players = [...of("c4_sr260_media_player"), ...of("c4_sr250_media_player")];
  const player = players[0];
  for (const extra of players.slice(1)) note(extra, `The remote's keys move from "${player.alias}"; this one's don't.`);
  if (player) {
    const e = effective4(player);
    const got = player.blueprint === "c4_sr260_media_player" ? sr260MediaPlayer(e) : sr250MediaPlayer(e);
    Object.assign(want, got.want);
    Object.assign(settings, got.settings);
    if (player.blueprint === "c4_sr260_media_player") {
      if (text(e.display_text).trim() !== "")
        note(player, `Its LCD text ("${text(e.display_text)}") doesn't move: c4_remote's screen shows the room and the player's app.`);
      const once = keys.filter((k2) => !rules.repeatKeys.includes(k2) && want[k2]?.kind === "command");
      if (once.length) changes2.push(HOLD_CHANGE);
    } else if (one(e.volume_player)) changes2.push("Mute goes only to a volume player that can mute.");
  }
  const menus = [];
  const dispatcherIds = dispatchers.flatMap((d) => d.entityId ? [d.entityId] : []);
  const shown = /* @__PURE__ */ new Set();
  const stillRun = /* @__PURE__ */ new Set();
  for (const key of keys) {
    const w = want[key];
    if (w?.kind !== "action") continue;
    const target = triggeredAutomation(w.action);
    const d = target && dispatchers.find((x) => x.entityId === target);
    if (d) {
      const e = effective4(d);
      menus.push({
        key,
        title: text(e.menu_title),
        kind: "custom",
        items: Array.from({ length: 8 }, (_, i) => ({ label: text(e[`item_${i + 1}`]), action: steps(e[`action_${i + 1}`]) })),
        player: [],
        exclude: "",
        entities: [],
        followRoom: false,
        actionFirst: false,
        areas: [],
        from: d.alias,
        timeout: durationSeconds(e.selection_timeout)
      });
      want[key] = { kind: "nothing" };
      shown.add(d.id);
      if (Number(e.initial_index ?? 0) !== 0) note(d, `Its menu opened on item ${Number(e.initial_index) + 1}; on c4_remote it opens on the first.`);
      if (JSON.stringify(e.show_trigger) !== JSON.stringify(r.defaults.c4_sr260_menu_dispatcher?.show_trigger))
        note(d, `Its own trigger doesn't move: ${labelOf[key]} shows the menu now.`);
    } else
      for (const id of mentions(w.action, dispatcherIds)) {
        const x = dispatchers.find((y) => y.entityId === id);
        stillRun.add(x.id);
        note(x, `It stays on: ${labelOf[key]}'s action runs it among other steps, and that action moves as it is.`);
      }
  }
  for (const d of dispatchers.filter((x) => !shown.has(x.id) && !stillRun.has(x.id)))
    note(d, `No key shows its menu (c4_remote shows a menu from a key), so it isn't moved.`);
  for (const a of of("c4_sr250_menu")) {
    const e = effective4(a);
    const timeout = durationSeconds(e.selection_timeout);
    for (const key of ["watch", "listen"]) {
      if (!one(e[`${key}_player`])) continue;
      menus.push({
        key,
        title: "",
        kind: "sources",
        items: [],
        player: one(e[`${key}_player`]),
        exclude: text(e[`${key}_exclude`]),
        entities: [],
        followRoom: false,
        actionFirst: false,
        areas: [],
        from: a.alias,
        timeout
      });
    }
    if (entities(e.list_entities).length)
      menus.push({
        key: "list",
        title: "",
        kind: "entities",
        items: [],
        player: [],
        exclude: "",
        entities: entities(e.list_entities),
        followRoom: false,
        actionFirst: false,
        areas: [],
        from: a.alias,
        timeout
      });
  }
  for (const a of of("c4_sr250_color_menus")) {
    const e = effective4(a);
    const timeout = durationSeconds(e.selection_timeout);
    const follow = one(e.room_helper) !== "";
    const titles = { red: "Lights", green: "Environment", yellow: "Favorites" };
    for (const key of ["red", "green", "yellow"]) {
      const list3 = entities(e[`${key}_entities`]);
      if (list3.length)
        menus.push({
          key,
          title: titles[key],
          kind: "entities",
          items: [],
          player: [],
          exclude: "",
          entities: list3,
          followRoom: follow && key !== "yellow",
          actionFirst: false,
          areas: [],
          from: a.alias,
          timeout
        });
    }
    const areas = entities(e.blue_areas);
    if (areas.length)
      menus.push({
        key: "blue",
        title: "Rooms",
        kind: "rooms",
        items: [],
        player: [],
        exclude: "",
        entities: [],
        followRoom: false,
        actionFirst: false,
        areas,
        from: a.alias,
        timeout
      });
    if (follow && (entities(e.red_entities).length || entities(e.green_entities).length))
      changes2.push(
        "Away from the remote's own room, the Red and Green menus list that room's lights, switches, fans, thermostats, scenes and scripts, where they listed lights and scenes (Red) and fans, thermostats and sensors (Green)."
      );
    if (entities(e.blue_exclude).length) note(a, `Its "Never show" entities don't move: a menu that follows the room lists all of that room's.`);
    if (text(e.short_names).trim() !== "") note(a, "Its short names don't move: the menus show each entity's name, without its room.");
    if (entities(e.red_entities).length + entities(e.green_entities).length + entities(e.yellow_entities).length > 0)
      changes2.push('A menu lists an unavailable entity too, marked "- ", where the colour-key menus left it out.');
  }
  const byKey = /* @__PURE__ */ new Map();
  for (const m of menus) {
    const first = byKey.get(m.key);
    if (!first) byKey.set(m.key, m);
    else left.push({ automation: m.from, what: `Its ${labelOf[m.key]} menu doesn't move: ${labelOf[m.key]} shows "${first.from}"'s menu.` });
  }
  const shape = menuShape(rules.catalogue);
  const kept = [...byKey.values()];
  for (const m of kept.slice(shape.menus))
    left.push({ automation: m.from, what: `Its ${labelOf[m.key]} menu doesn't move: c4_remote has ${shape.menus} menus.` });
  const placed2 = kept.slice(0, shape.menus);
  for (const m of placed2) if (want[m.key]?.kind === "action") m.actionFirst = true;
  const timeouts = [...new Set(placed2.flatMap((m) => m.timeout === void 0 ? [] : [m.timeout]))];
  const screenFrom = /* @__PURE__ */ new Map();
  for (const b of ["c4_sr260_screen", "c4_sr250_now_playing", "c4_sr250_room_display", "c4_sr250_color_menus"])
    for (const a of of(b)) {
      const e = effective4(a);
      for (const [from, to] of Object.entries(SCREEN_FROM[b] ?? {})) {
        const v = SINGLE_ENTITY.has(to) ? one(e[from]) : e[from];
        if (v === void 0 || v === "" || Array.isArray(v) && v.length === 0) continue;
        if (!(to in settings) || settings[to] === "") {
          settings[to] = v;
          screenFrom.set(to, a.alias);
        } else if (JSON.stringify(settings[to]) !== JSON.stringify(v))
          note(
            a,
            `${SETTING_NAMES[to] ?? to} here (${JSON.stringify(v)}) doesn't move: "${screenFrom.get(to)}" has ${JSON.stringify(settings[to])}.`
          );
      }
    }
  if (!of("c4_sr250_room_display").length) changes2.push(`Line 1 of the screen shows the remote's room: its area in Home Assistant, else "Home".`);
  if (r.model === "C4-SR260" && !of("c4_sr260_screen").length)
    changes2.push("c4_remote sets the SR260's text colour: by the screen player's state when it has one, else white.");
  if (screenFrom.get("screen_player") && !of("c4_sr260_screen").length && !of("c4_sr250_now_playing").length)
    changes2.push("Line 2 shows the player's app all the time, not only after a pick from a colour-key menu.");
  const base = { remote: r.remote };
  const config = readRemoteConfig(base, rules);
  for (const [k2, v] of Object.entries(settings))
    if (k2 in config.settings) config.settings[k2] = SINGLE_ENTITY.has(k2) ? entityOf(v) === "" ? [] : v : structuredClone(v);
  if (timeouts.length) {
    const sel = rules.catalogue.inputs.get("menu_timeout")?.selector;
    const longest = Math.max(...timeouts);
    const kept2 = Math.min(Math.max(longest, sel?.min ?? longest), sel?.max ?? longest);
    config.settings.menu_timeout = kept2;
    if (kept2 !== longest) changes2.push(`Every menu closes after ${kept2} s, the ${kept2 < longest ? "most" : "least"} c4_remote takes, not ${longest} s.`);
    else if (timeouts.length > 1) changes2.push(`Every menu closes after ${kept2} s, the longest of the menus' timeouts.`);
  }
  placed2.forEach((m, i) => {
    const items = config.menus[i].items.map((it, j) => {
      const from = m.items[j];
      return from ? { label: from.label, action: from.action.length ? { kind: "yaml", value: from.action } : { kind: "none" } } : it;
    });
    const { from: _from, timeout: _timeout, ...rest } = m;
    config.menus[i] = { ...rest, items };
  });
  const presets = ["custom", ...Object.keys(rules.presets).filter((p) => p !== "custom")];
  let best;
  for (const preset of presets) {
    const table = rules.presets[preset] ?? {};
    const out = {};
    let cost = 0;
    let ok = true;
    for (const key of keys) {
      const got = keyInputs(key, want[key] ?? { kind: "nothing" }, table, config.settings, rules);
      if (!got) {
        ok = false;
        break;
      }
      out[key] = got;
      cost += Object.keys(got).length;
    }
    if (ok && (!best || cost < best.cost)) best = { preset, inputs: out, cost };
  }
  const chosen = best;
  config.settings.preset = chosen.preset;
  for (const [key, got] of Object.entries(chosen.inputs)) {
    if (!config.keys[key]) continue;
    if (got.command !== void 0) config.keys[key].command = got.command;
    if (got.action) config.keys[key].action = { kind: "yaml", value: got.action };
  }
  const replaces = r.automations.filter((a) => a.enabled && !stillRun.has(a.id) && (a.blueprint !== "c4_sr260_menu_dispatcher" || shown.has(a.id))).map((a) => a.id);
  return { inputs: writeRemoteConfig(config, base, rules), left, changes: [...new Set(changes2)], replaces };
}

// src/model/appearance.ts
var FINISHES = {
  White: {
    plate: ["#fbfaf7", "#ecebe6"],
    cap: ["#ffffff", "#f3f2ee", "#dcd9d2"],
    line: "#cfcbc2",
    opening: "#d9d5cc",
    ink: "#6d6a63",
    unlit: "#b9b5ac",
    dark: false
  },
  "Snow White": {
    plate: ["#ffffff", "#f1f2f3"],
    cap: ["#ffffff", "#f7f8f9", "#e1e3e5"],
    line: "#d3d6d9",
    opening: "#dfe1e3",
    ink: "#676b70",
    unlit: "#bfc3c7",
    dark: false
  },
  Ivory: {
    plate: ["#f7f0de", "#e9dfc7"],
    cap: ["#fbf5e6", "#efe6cf", "#d9cdb0"],
    line: "#cfc2a3",
    opening: "#d8ccae",
    ink: "#6f6550",
    unlit: "#bdb092",
    dark: false
  },
  "Light Almond": {
    plate: ["#f1e8d8", "#e2d7c3"],
    cap: ["#f6eee0", "#e9dfcc", "#d3c6ad"],
    line: "#c9bba0",
    opening: "#d2c5aa",
    ink: "#6b604d",
    unlit: "#b6a98e",
    dark: false
  },
  Biscuit: {
    plate: ["#ece0c9", "#dccdb1"],
    cap: ["#f1e6d1", "#e3d6bc", "#cbbb9b"],
    line: "#c1af8e",
    opening: "#cbba98",
    ink: "#665a44",
    unlit: "#ad9e80",
    dark: false
  },
  Aluminum: {
    plate: ["#d9dbdd", "#b4b7ba"],
    cap: ["#e4e6e8", "#c9ccce", "#a7aaad"],
    line: "#9a9da0",
    opening: "#a3a6a9",
    ink: "#45484b",
    unlit: "#8d9093",
    dark: false
  },
  Brown: {
    plate: ["#5e4838", "#443327"],
    cap: ["#6a5241", "#58432f", "#3e2e22"],
    line: "#33251b",
    opening: "#3a2b20",
    ink: "#d9c8b4",
    unlit: "#2c2018",
    dark: true
  },
  Black: {
    plate: ["#333336", "#1e1e20"],
    cap: ["#3c3c40", "#2c2c2f", "#1b1b1d"],
    line: "#141416",
    opening: "#161618",
    ink: "#c9c9cc",
    unlit: "#101012",
    dark: true
  }
};
var DEFAULT_FINISH = "White";
var ENGRAVING_MAX = 32;
function cleanAppearance(x) {
  if (!x || typeof x !== "object") return null;
  const o = x;
  const out = {};
  if (typeof o.finish === "string" && Object.hasOwn(FINISHES, o.finish) && o.finish !== DEFAULT_FINISH) out.finish = o.finish;
  if (o.engravings && typeof o.engravings === "object") {
    const engravings = {};
    for (const [k2, v] of Object.entries(o.engravings)) {
      if (!/^[1-6]$/.test(k2) || typeof v !== "string") continue;
      const text2 = v.replace(/\s+/g, " ").trim().slice(0, ENGRAVING_MAX);
      if (text2) engravings[k2] = text2;
    }
    if (Object.keys(engravings).length) out.engravings = engravings;
  }
  return out.finish || out.engravings ? out : null;
}

// src/model/studio-export.ts
var EXPORT_FORMAT = "control4-studio-export";
var EXPORT_VERSION = 1;
var IMPORT_MAX_BYTES = 15 * 1024 * 1024;
var VERSION_MAX_CHARS = 256 * 1024;
var AHEAD_MS = 24 * 60 * 60 * 1e3;
var ABOUT = "What Control4 Studio keeps for itself: each device's finish and keycap engravings, and the earlier versions of each automation it saved. The automations themselves are not in this file: they are Home Assistant's, and Home Assistant's own backup covers them. The blueprints' earlier copies are not in it either. Import it at the foot of Control4 Studio's device list.";
var newestFirst = (a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0;
function writeExport(o) {
  const device = (d, looks2) => {
    const appearance = looks2 ? cleanAppearance(d.appearance) : null;
    if (!appearance && d.earlier.length === 0) return [];
    return [
      {
        ieee: d.ieee,
        id: d.id,
        name: d.name,
        model: d.model,
        ...appearance ? { appearance } : {},
        ...d.earlier.length && d.automation ? { automation: d.automation } : {},
        ...d.earlier.length ? { earlier: [...d.earlier].sort(newestFirst) } : {}
      }
    ];
  };
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    studio: o.studio,
    exported: new Date(o.now).toISOString(),
    about: ABOUT,
    devices: o.devices.flatMap((d) => device(d, true)),
    remotes: o.remotes.flatMap((d) => device(d, false)),
    alerts: o.alerts.filter((a) => a.earlier.length).map((a) => ({ id: a.id, name: a.name, devices: a.devices, earlier: [...a.earlier].sort(newestFirst) }))
  };
}
var BLUEPRINT = { device: "c4_device", remote: "c4_remote", alert: "c4_kp_led_notify" };
var WORD = { device: "device", remote: "remote", alert: "LED alert" };
var isRecord3 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var lineOf = (x, max) => typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "";
var count = (n, one2, many = `${one2}s`) => `${n} ${n === 1 ? one2 : many}`;
function timeProblem(at, now) {
  if (typeof at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)) return "no time Studio can read";
  const t = Date.parse(at);
  if (Number.isNaN(t) || new Date(t).toISOString() !== at) return "no time Studio can read";
  return t > now + AHEAD_MS ? "dated in the future" : void 0;
}
function configProblem(config, kind) {
  const uses = isRecord3(config) ? config.use_blueprint : void 0;
  const fits = isRecord3(uses) && typeof uses.path === "string" && new RegExp(`(^|/)${BLUEPRINT[kind]}\\.yaml$`).test(uses.path) && isRecord3(uses.input) && ["id", "alias", "description"].every(
    (k2) => config[k2] === void 0 || typeof config[k2] === "string"
  );
  if (!fits) return `not a ${BLUEPRINT[kind]} set-up`;
  return JSON.stringify(config).length > VERSION_MAX_CHARS ? "too large" : void 0;
}
function readVersions(list3, kind, now) {
  const left = /* @__PURE__ */ new Map();
  const leave = (why) => left.set(why, (left.get(why) ?? 0) + 1);
  const versions = /* @__PURE__ */ new Map();
  if (list3 !== void 0 && !Array.isArray(list3)) leave("not a list");
  for (const v of Array.isArray(list3) ? list3 : []) {
    const problem = !isRecord3(v) ? "not a version" : timeProblem(v.at, now) ?? configProblem(v.config, kind);
    if (problem) leave(problem);
    else if (versions.has(v.at)) leave("the same time twice");
    else versions.set(v.at, { at: v.at, config: v.config });
  }
  return { versions: [...versions.values()].sort(newestFirst), left };
}
function readName(x) {
  if (!isRecord3(x)) return null;
  const ieee = typeof x.ieee === "string" && /^0x[0-9a-f]{16}$/i.test(x.ieee) ? x.ieee.toLowerCase() : null;
  const id = typeof x.id === "string" && /^[0-9a-f]{32}$/.test(x.id) ? x.id : null;
  if (!ieee && !id) return null;
  return { ieee, id, name: lineOf(x.name, 200), model: lineOf(x.model, 60) };
}
var UPGRADES = {};
function readExport(text2, o) {
  const current = o.current ?? EXPORT_VERSION;
  const upgrades = o.upgrades ?? UPGRADES;
  let file;
  try {
    file = JSON.parse(text2);
  } catch {
    return { ok: false, error: "This isn't a Control4 Studio export: it isn't JSON." };
  }
  if (!isRecord3(file) || file.format !== EXPORT_FORMAT) return { ok: false, error: "This isn't a Control4 Studio export: it doesn't say it is one." };
  const version = file.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0)
    return { ok: false, error: "This Control4 Studio export doesn't say which version of the file it is." };
  const studio = lineOf(file.studio, 40);
  if (version > current)
    return {
      ok: false,
      error: `This export is from a newer Control4 Studio${studio ? ` (${studio})` : ""}: its file is version ${version}, and this Studio reads up to version ${current}. Update Control4 Studio, then import it again.`
    };
  for (let v = version; v < current; v++) {
    const step = upgrades[v];
    if (!step) return { ok: false, error: `This export's file is version ${version}, which this Control4 Studio can't read.` };
    try {
      file = step(file);
    } catch {
      file = null;
    }
    if (!isRecord3(file)) return { ok: false, error: `This export is damaged: Studio couldn't read it as a version ${version} file.` };
  }
  const doc = file;
  const lists = { devices: doc.devices ?? [], remotes: doc.remotes ?? [], alerts: doc.alerts ?? [] };
  for (const [name, list3] of Object.entries(lists)) if (!Array.isArray(list3)) return { ok: false, error: `This export is damaged: its ${name} aren't a list.` };
  const refused = [];
  const leftOut = (name, left) => {
    for (const [why, n] of left) refused.push(`${name}: ${count(n, "earlier version")} left out (${why}).`);
  };
  const devices = (list3, kind) => list3.flatMap((x, i) => {
    const named = readName(x);
    if (!named) {
      refused.push(`A ${kind} in the file (number ${i + 1}) has no Zigbee address or Home Assistant id Studio can read: left out.`);
      return [];
    }
    const entry = x;
    const appearance = kind === "device" ? cleanAppearance(entry.appearance) : null;
    const { versions, left } = readVersions(entry.earlier, kind, o.now);
    leftOut(named.name || named.ieee || named.id || kind, left);
    const automation = lineOf(entry.automation, 200);
    return [
      {
        ...named,
        ...appearance ? { appearance } : {},
        ...versions.length && automation ? { automation } : {},
        ...versions.length ? { earlier: versions } : {}
      }
    ];
  });
  const walls = devices(lists.devices, "device");
  const remotes = devices(lists.remotes, "remote");
  const alerts = lists.alerts.flatMap((x, i) => {
    const id = isRecord3(x) ? lineOf(x.id, 200) : "";
    const name = isRecord3(x) ? lineOf(x.name, 200) : "";
    if (!isRecord3(x) || !id && !name) {
      refused.push(`An LED alert in the file (number ${i + 1}) has no automation id or name: left out.`);
      return [];
    }
    const { versions, left } = readVersions(x.earlier, "alert", o.now);
    leftOut(name || id, left);
    const on = Array.isArray(x.devices) ? x.devices.flatMap((d) => readName(d) ?? []) : [];
    return [{ id, name, devices: on, earlier: versions }];
  });
  const exported = typeof doc.exported === "string" && !Number.isNaN(Date.parse(doc.exported)) ? new Date(doc.exported).toISOString() : "";
  return {
    ok: true,
    file: {
      format: EXPORT_FORMAT,
      version: current,
      studio,
      exported,
      about: ABOUT,
      devices: walls,
      remotes,
      alerts
    },
    refused
  };
}
var changeOf = (to, from, replace) => from === to ? "same" : from === null ? "set" : replace ? "replace" : "keep";
var changes = (c) => c === "set" || c === "replace";
function pair(file, here2, keys) {
  const found = /* @__PURE__ */ new Map();
  const taken = /* @__PURE__ */ new Set();
  const twice = /* @__PURE__ */ new Set();
  for (const key of keys)
    for (const f of file) {
      const value = key.of(f);
      if (found.has(f) || twice.has(f) || !value) continue;
      const matches = here2.filter((h) => key.in(h) === value);
      if (matches.length === 0 || key.onlyOne && matches.length > 1) continue;
      if (taken.has(matches[0])) twice.add(f);
      else {
        taken.add(matches[0]);
        found.set(f, { here: matches[0], by: key.by });
      }
    }
  return { found, twice };
}
function mergeVersions(file, kept, keep2) {
  const here2 = new Set(kept);
  const fresh = file.filter((v) => !here2.has(v.at));
  const last = new Set([...kept, ...fresh.map((v) => v.at)].sort().reverse().slice(0, keep2));
  const add = fresh.filter((v) => last.has(v.at));
  return { add, here: file.length - fresh.length, older: fresh.length - add.length, drop: add.length ? kept.filter((t) => !last.has(t)).length : 0 };
}
function planImport(o) {
  const items = [];
  const missing = [];
  const refused = [...o.refused ?? []];
  const looks2 = [];
  const versions = [];
  const versionsOf = (earlier, automation, kept) => {
    if (!earlier?.length) return void 0;
    if (!automation) return { add: 0, here: 0, older: 0, drop: 0, unplaced: earlier.length };
    const m = mergeVersions(earlier, kept, o.keep);
    if (m.add.length) versions.push({ automation, add: m.add });
    return { add: m.add.length, here: m.here, older: m.older, drop: m.drop, unplaced: 0 };
  };
  const second = (kind, name) => refused.push(`${name || `A ${WORD[kind]}`}: the file has it twice; the second one is left out.`);
  for (const kind of ["device", "remote"]) {
    const file = kind === "device" ? o.file.devices : o.file.remotes;
    const { found: found2, twice: twice2 } = pair(file, kind === "device" ? o.here.devices : o.here.remotes, [
      { by: "address", of: (f) => f.ieee, in: (h) => h.ieee },
      { by: "id", of: (f) => f.id, in: (h) => h.id }
    ]);
    for (const f of file) {
      const match = found2.get(f);
      if (twice2.has(f)) second(kind, f.name);
      else if (!match)
        missing.push({
          kind,
          name: f.name,
          model: f.model,
          ieee: f.ieee,
          finish: !!f.appearance?.finish,
          engravings: Object.keys(f.appearance?.engravings ?? {}).length,
          versions: f.earlier?.length ?? 0
        });
      else {
        const { here: here2, by } = match;
        const item = { kind, id: here2.id, name: here2.name, by, engravings: [] };
        const look = structuredClone(here2.appearance ?? {});
        if (f.appearance?.finish) {
          const from = here2.appearance?.finish ?? null;
          item.finish = { to: f.appearance.finish, from, change: changeOf(f.appearance.finish, from, o.replace) };
          if (changes(item.finish.change)) look.finish = f.appearance.finish;
        }
        for (const [button, to] of Object.entries(f.appearance?.engravings ?? {}).sort()) {
          const from = here2.appearance?.engravings?.[button] ?? null;
          const change = changeOf(to, from, o.replace);
          item.engravings.push({ button, to, from, change });
          if (changes(change)) look.engravings = { ...look.engravings, [button]: to };
        }
        if (item.finish && changes(item.finish.change) || item.engravings.some((e) => changes(e.change))) looks2.push({ id: here2.id, look });
        const v = versionsOf(f.earlier, here2.automation, here2.kept);
        if (v) item.versions = v;
        items.push(item);
      }
    }
  }
  const { found, twice } = pair(o.file.alerts, o.here.alerts, [
    { by: "id", of: (f) => f.id, in: (h) => h.id },
    { by: "name", of: (f) => f.name, in: (h) => h.name, onlyOne: true }
  ]);
  for (const f of o.file.alerts) {
    const match = found.get(f);
    if (twice.has(f)) second("alert", f.name);
    else if (!match) missing.push({ kind: "alert", name: f.name || f.id, model: "", ieee: null, finish: false, engravings: 0, versions: f.earlier.length });
    else {
      const v = versionsOf(f.earlier, match.here.id, match.here.kept);
      items.push({ kind: "alert", id: match.here.id, name: match.here.name, by: match.by, engravings: [], ...v ? { versions: v } : {} });
    }
  }
  const changed = items.reduce(
    (n, i) => n + (i.finish && changes(i.finish.change) ? 1 : 0) + i.engravings.filter((e) => changes(e.change)).length + (i.versions?.add ?? 0),
    0
  );
  return {
    summary: { studio: o.file.studio, exported: o.file.exported, replace: o.replace, items, missing, refused, changes: changed },
    looks: looks2,
    versions
  };
}

// src/server/answers.ts
import { gzipSync } from "node:zlib";

// src/server/server-log.ts
var KEPT_LINES = 200;
function recentLog(max = KEPT_LINES, now = () => /* @__PURE__ */ new Date()) {
  const kept = [];
  return {
    add(level, text2) {
      kept.push({ at: now().toISOString(), level, text: text2 });
      if (kept.length > max) kept.splice(0, kept.length - max);
    },
    lines: () => [...kept]
  };
}
var serverLog = recentLog();
function logWarning(text2) {
  console.log(text2);
  serverLog.add("warn", text2);
}

// src/server/answers.ts
var MAX_BODY = 1e6;
var RequestError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.name = "RequestError";
    this.status = status;
  }
};
var takesGzip = (req) => /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
function sendBody(req, res, status, type, body, cache, headers2 = {}) {
  const raw = typeof body === "string" ? Buffer.from(body) : body;
  const gz = raw.length > 1024 && takesGzip(req) && !type.startsWith("image/png") && !type.startsWith("font/");
  res.writeHead(status, { "Content-Type": type, "Cache-Control": cache, Vary: "Accept-Encoding", ...gz ? { "Content-Encoding": "gzip" } : {}, ...headers2 });
  res.end(gz ? gzipSync(raw) : raw);
}
function sendFile(req, res, name, body) {
  const safe2 = name.replace(/[^\w.-]/g, "_");
  sendBody(req, res, 200, "application/json", `${JSON.stringify(body, null, 2)}
`, "no-store", { "Content-Disposition": `attachment; filename="${safe2}"` });
}
var sendJson = (req, res, status, body) => sendBody(req, res, status, "application/json", typeof body === "string" ? body : JSON.stringify(body), "no-store");
var STACK_LINES = 12;
var isOwnMessage = (e) => e instanceof Error && e.constructor === Error;
function logFailure(req, status, message, thrown) {
  const path4 = (req.url ?? "/").split("?")[0];
  const line = `Control4 Studio: ${req.method ?? "GET"} ${path4} ${thrown === void 0 ? "answered" : "failed"} ${status}: ${message}`;
  if (status < 500) return logWarning(line);
  const more = [];
  if (thrown instanceof Error && !isOwnMessage(thrown)) {
    if (thrown.stack) more.push(thrown.stack);
    if (thrown.cause !== void 0) more.push(`  caused by: ${String(thrown.cause)}`);
  }
  for (const l of [line, ...more]) console.error(l);
  serverLog.add("error", [line, ...more].join("\n").split("\n").slice(0, STACK_LINES).join("\n"));
}
var errorOf = (body) => String(body?.error ?? "");
function send(req, res, status, body) {
  if (status >= 400) logFailure(req, status, errorOf(body));
  sendJson(req, res, status, body);
}
function refuse(req, res, status, text2) {
  logFailure(req, status, text2);
  sendBody(req, res, status, "text/plain", text2, "no-store");
}
function sendThrown(req, res, e) {
  const status = e instanceof RequestError ? e.status : 502;
  const message = e instanceof Error ? e.message : String(e);
  logFailure(req, status, message, e instanceof RequestError ? void 0 : e);
  if (res.headersSent) res.end();
  else sendJson(req, res, status, { error: message });
}
function decoded(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    throw new RequestError(400, "request address can't be read");
  }
}
function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      if (size > max) return;
      size += c.length;
      if (size <= max) return void chunks.push(c);
      chunks.length = 0;
      reject(new RequestError(413, "request too large"));
    });
    req.on("end", () => {
      if (size > max) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new RequestError(400, "request is not JSON"));
      }
    });
    req.on("error", reject);
  });
}

// src/server/appearance.ts
import fs2 from "node:fs";

// src/server/backups.ts
import fs from "node:fs";
import path from "node:path";
var KEEP = 10;
var noBackups = { write: () => "", remove: () => {
}, prune: () => {
}, list: () => [], add: () => false };
var stampOf = (at) => at.replace(/[:.]/g, "-");
var atOf = (stamp) => stamp.replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, "T$1:$2:$3.$4Z");
var STAMP = String.raw`\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z`;
function isTime(at) {
  const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at) ? Date.parse(at) : Number.NaN;
  return !Number.isNaN(t) && new Date(t).toISOString() === at;
}
function freeTime(taken, now = Date.now()) {
  let t = now;
  while (taken(new Date(t).toISOString())) t++;
  return new Date(t).toISOString();
}
function memoryKept() {
  const kept = /* @__PURE__ */ new Map();
  const of = (id) => kept.get(id) ?? [];
  return {
    write(id, value) {
      const at = freeTime((t) => of(id).some((b) => b.at === t));
      kept.set(id, [{ at, value: structuredClone(value) }, ...of(id)]);
      return at;
    },
    add(id, at, value) {
      if (!isTime(at) || of(id).some((b) => b.at === at)) return false;
      kept.set(
        id,
        [...of(id), { at, value: structuredClone(value) }].sort((a, b) => a.at < b.at ? 1 : -1)
      );
      return true;
    },
    remove(id, at) {
      kept.set(
        id,
        of(id).filter((b) => b.at !== at)
      );
    },
    prune(id) {
      kept.set(id, of(id).slice(0, KEEP));
    },
    list: (id) => structuredClone(of(id))
  };
}
function memoryBackups() {
  const kept = memoryKept();
  return { ...kept, list: (id) => kept.list(id).map((b) => ({ at: b.at, config: b.value })) };
}
function writeWhole(file, text2) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  try {
    fs.writeFileSync(tmp, text2);
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}
var safe = (id) => id.replace(/[^a-z0-9_]/gi, "_");
function fileBackups(dir) {
  const folderOf = (id) => path.join(dir, safe(id));
  const fileOf = (id, at) => path.join(folderOf(id), `${stampOf(at)}.json`);
  const filesOf = (id) => fs.existsSync(folderOf(id)) ? fs.readdirSync(folderOf(id)).filter((f) => f.endsWith(".json")).sort() : [];
  return {
    write(id, config) {
      const at = freeTime((t) => fs.existsSync(fileOf(id, t)));
      writeWhole(fileOf(id, at), JSON.stringify({ at, config }, null, 2));
      return at;
    },
    add(id, at, config) {
      if (!isTime(at) || fs.existsSync(fileOf(id, at))) return false;
      writeWhole(fileOf(id, at), JSON.stringify({ at, config }, null, 2));
      return true;
    },
    remove(id, at) {
      if (new RegExp(`^${STAMP}$`).test(stampOf(at))) fs.rmSync(fileOf(id, at), { force: true });
    },
    prune(id) {
      const files2 = filesOf(id);
      for (const f of files2.slice(0, Math.max(0, files2.length - KEEP))) fs.rmSync(path.join(folderOf(id), f));
    },
    list(id) {
      return filesOf(id).reverse().flatMap((f) => {
        try {
          return [JSON.parse(fs.readFileSync(path.join(folderOf(id), f), "utf8"))];
        } catch {
          return [];
        }
      });
    }
  };
}
var BackupError = class extends Error {
  constructor(cause) {
    super(`Nothing was changed: Studio couldn't keep a copy of what this replaces (${cause instanceof Error ? cause.message : String(cause)}).`);
    this.name = "BackupError";
  }
};
async function replacing(o) {
  let at;
  try {
    at = o.keep();
  } catch (e) {
    throw new BackupError(e);
  }
  let written;
  try {
    written = await o.write();
  } catch (e) {
    try {
      if (at !== void 0 && await o.unchanged()) o.backups.remove(o.id, at);
    } catch {
    }
    throw e;
  }
  try {
    if (at !== void 0) o.backups.prune(o.id);
  } catch {
  }
  return written;
}

// src/server/appearance.ts
function keep(read2, write) {
  return {
    all: () => structuredClone(read2()),
    get: (id) => structuredClone(read2()[id] ?? null),
    set(id, look) {
      const all = { ...read2() };
      const clean = cleanAppearance(look);
      if (clean) all[id] = clean;
      else delete all[id];
      write(all);
      return structuredClone(clean);
    }
  };
}
function memoryAppearances(start = {}) {
  let held = structuredClone(start);
  return keep(
    () => held,
    (all) => {
      held = all;
    }
  );
}
function fileAppearances(file) {
  let held;
  const read2 = () => {
    if (held) return held;
    try {
      const raw = JSON.parse(fs2.readFileSync(file, "utf8"));
      const all = {};
      for (const [id, v] of Object.entries(raw)) {
        const clean = cleanAppearance(v);
        if (clean) all[id] = clean;
      }
      held = all;
    } catch (e) {
      held = {};
      if (fs2.existsSync(file)) {
        let kept = `kept as ${file}.unreadable`;
        try {
          fs2.copyFileSync(file, `${file}.unreadable`);
        } catch (why) {
          kept = `and not kept: ${why.message}`;
        }
        logWarning(`Control4 Studio: the devices' finishes and engravings couldn't be read (${e.message}), ${kept}`);
      }
    }
    return held;
  };
  return keep(read2, (all) => {
    writeWhole(file, JSON.stringify(all, null, 2));
    held = all;
  });
}

// src/server/blueprint-backups.ts
import fs3 from "node:fs";
import path2 from "node:path";

// src/server/blueprint-check.ts
var import_yaml3 = __toESM(require_dist(), 1);
import { createHash } from "node:crypto";
var sha256 = (text2) => createHash("sha256").update(text2).digest("hex");
var isRecord4 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var LISTED = /* @__PURE__ */ new Set(["domain", "device_class"]);
function selectorContent(kind, settings) {
  if (!isRecord4(settings)) return settings ?? {};
  const out = {};
  for (const [k2, v] of Object.entries(settings)) {
    if (v === false) continue;
    if (LISTED.has(k2) && typeof v === "string") out[k2] = [v];
    else if (k2 === "filter" && Array.isArray(v)) out[k2] = v.map((f) => selectorContent("filter", f));
    else out[k2] = v;
  }
  if (kind === "number") {
    if (out.step === 1) delete out.step;
    if (out.mode === "slider") delete out.mode;
  }
  return out;
}
function canonical(node, key = "") {
  if (Array.isArray(node)) return node.map((x) => canonical(x));
  if (!isRecord4(node)) return node;
  if (key === "selector")
    return Object.fromEntries(
      Object.keys(node).sort().map((kind) => [kind, canonical(selectorContent(kind, node[kind]))])
    );
  return Object.fromEntries(
    Object.keys(node).sort().map((k2) => [k2, canonical(node[k2], k2)])
  );
}
function blueprintContent(yaml) {
  const doc = (0, import_yaml3.parseDocument)(yaml, { customTags: [INPUT_TAG], uniqueKeys: true });
  if (doc.errors.length) return void 0;
  const data = doc.toJS();
  if (isRecord4(data.blueprint)) delete data.blueprint.source_url;
  return JSON.stringify(canonical(data));
}
var studios = /* @__PURE__ */ new Map();
function studiosCopy(bundled) {
  let read2 = studios.get(bundled);
  if (!read2) {
    read2 = { content: blueprintContent(bundled), inputs: readCatalogue(bundled).inputs };
    studios.set(bundled, read2);
  }
  return read2;
}
var saysStudios = (content, bundled) => content !== void 0 && content === studiosCopy(bundled).content;
function inputDifferences(installed, bundled) {
  let theirs;
  try {
    theirs = readCatalogue(installed).inputs;
  } catch {
    return { onlyInstalled: [], onlyBundled: [], changedDefaults: [] };
  }
  const ours = studiosCopy(bundled).inputs;
  return {
    onlyInstalled: [...theirs.keys()].filter((k2) => !ours.has(k2)),
    onlyBundled: [...ours.keys()].filter((k2) => !theirs.has(k2)),
    changedDefaults: [...ours.keys()].filter((k2) => theirs.has(k2) && JSON.stringify(ours.get(k2)?.default) !== JSON.stringify(theirs.get(k2)?.default))
  };
}
function compareBlueprints(path4, installed, bundled, bundledVersion) {
  const bundledHash = sha256(bundled);
  const base = { path: path4, bundledHash, bundledVersion, onlyInstalled: [], onlyBundled: [], changedDefaults: [] };
  if (installed === void 0) return { ...base, readable: false, same: false };
  const installedHash = sha256(installed);
  if (installedHash === bundledHash) return { ...base, readable: true, same: true, installedHash };
  if (saysStudios(blueprintContent(installed), bundled)) return { ...base, readable: true, same: true, installedHash };
  return { ...base, readable: true, same: false, installedHash, ...inputDifferences(installed, bundled) };
}

// src/server/blueprint-backups.ts
var STUDIO_BLUEPRINTS = ["c4_device", "c4_remote", "c4_kp_led_notify"];
function memoryBlueprintBackups() {
  const kept = memoryKept();
  return { ...kept, list: (blueprint) => kept.list(blueprint).map((b) => ({ at: b.at, yaml: b.value })) };
}
function fileBlueprintBackups(dir) {
  const fileOf = (blueprint, at) => path2.join(dir, `${stampOf(at)}-${blueprint}.yaml`);
  const filesOf = (blueprint) => {
    const name = new RegExp(`^${STAMP}-${blueprint}\\.yaml$`);
    return fs3.existsSync(dir) ? fs3.readdirSync(dir).filter((f) => name.test(f)).sort() : [];
  };
  return {
    write(blueprint, yaml) {
      const at = freeTime((t) => fs3.existsSync(fileOf(blueprint, t)));
      writeWhole(fileOf(blueprint, at), yaml);
      return at;
    },
    remove(blueprint, at) {
      if (new RegExp(`^${STAMP}$`).test(stampOf(at))) fs3.rmSync(fileOf(blueprint, at), { force: true });
    },
    prune(blueprint) {
      const files2 = filesOf(blueprint);
      for (const f of files2.slice(0, Math.max(0, files2.length - KEEP))) fs3.rmSync(path2.join(dir, f));
    },
    list(blueprint) {
      return filesOf(blueprint).reverse().flatMap((f) => {
        try {
          return [{ at: atOf(f.slice(0, -`-${blueprint}.yaml`.length)), yaml: fs3.readFileSync(path2.join(dir, f), "utf8") }];
        } catch {
          return [];
        }
      });
    }
  };
}
var read = /* @__PURE__ */ new Map();
var saysOf = (yaml) => sha256(blueprintContent(yaml) ?? yaml);
function readCopy(yaml, bundled) {
  const key = `${sha256(bundled)} ${sha256(yaml)}`;
  let copy = read.get(key);
  if (!copy) {
    const content = blueprintContent(yaml);
    const studios2 = yaml === bundled || saysStudios(content, bundled);
    const d = studios2 ? { onlyInstalled: [], onlyBundled: [], changedDefaults: [] } : inputDifferences(yaml, bundled);
    copy = { says: sha256(content ?? yaml), studios: studios2, onlyCopy: d.onlyInstalled, onlyStudio: d.onlyBundled, changedDefaults: d.changedDefaults };
    read.set(key, copy);
  }
  return copy;
}
async function copiesOf(backups2, blueprint, installed, bundled) {
  const theirs = installed === void 0 ? void 0 : saysOf(installed);
  const copies = [];
  for (const b of backups2.list(blueprint)) {
    const before = read.size;
    const { says, ...differs } = readCopy(b.yaml, bundled);
    copies.push({ at: b.at, current: says === theirs, ...differs });
    if (read.size > before) await new Promise((next) => setImmediate(next));
  }
  return copies;
}
async function installCopy(store2, backups2, at, yaml, sourceUrl2) {
  if (!store2.installBlueprint) return { ok: false, status: 501, error: "This server can't install blueprints." };
  const install = store2.installBlueprint.bind(store2);
  const replaced = at.replaced;
  try {
    await replacing({
      backups: backups2,
      id: at.blueprint,
      keep: () => replaced === void 0 ? void 0 : backups2.write(at.blueprint, replaced),
      write: () => install(at.path, yaml, sourceUrl2),
      unchanged: async () => await at.read(at.path) === replaced
    });
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, status: 500, error: e.message };
    throw e;
  }
  return { ok: true };
}
async function putBack(store2, backups2, at, time) {
  if (typeof time !== "string") return { ok: false, status: 400, error: "The page sent a request this server can't read." };
  const copy = backups2.list(at.blueprint).find((b) => b.at === time);
  if (!copy) return { ok: false, status: 404, error: `No such earlier copy of ${at.blueprint}. Reload to see the ones Studio has.` };
  return installCopy(store2, backups2, at, copy.yaml);
}

// contract/control4-z2m.json
var control4_z2m_default = {
  about: "What Home Assistant automations can rely on from control4-z2m. Written by test/ha-contract.test.ts; do not edit.",
  sharedTopic: "control4",
  gestures: {
    press: "initial_switch_press",
    release: "remote_button_short_release",
    single: "remote_button_short_press",
    double: "remote_button_double_press",
    triple: "remote_button_triple_press",
    quadruple: "remote_button_quadruple_press",
    hold: "remote_button_long_press",
    hold_release: "remote_button_long_release",
    fast_single: "remote_button_fast_short_press",
    fast_double: "remote_button_fast_double_press",
    fast_triple: "remote_button_fast_triple_press",
    fast_quadruple: "remote_button_fast_quadruple_press",
    tap_known: "remote_button_tap_known"
  },
  tapWindow: {
    defaultMs: 550,
    minMs: 250,
    maxMs: 1500,
    option: "tap_window"
  },
  buttons: {
    paddle: {
      "0": "top",
      "1": "top",
      "5": "bottom"
    },
    fan: {
      "0": "top",
      "1": "high",
      "2": "medium_high",
      "3": "medium_low",
      "4": "low",
      "5": "off"
    },
    outlet: {
      "0": "outlet_1",
      "1": "outlet_2"
    }
  },
  models: [
    {
      model: "C4-APD120",
      family: "apd120",
      aliases: [
        "C4-APD120",
        "C4-APD120-B",
        "C4-APD120-W"
      ],
      description: "Adaptive phase dimmer",
      actions: {
        top_press: "initial_switch_press",
        top_release: "remote_button_short_release",
        top_single: "remote_button_short_press",
        top_double: "remote_button_double_press",
        top_triple: "remote_button_triple_press",
        top_quadruple: "remote_button_quadruple_press",
        top_hold: "remote_button_long_press",
        top_hold_release: "remote_button_long_release",
        top_tap_known: "remote_button_tap_known",
        top_fast_single: "remote_button_fast_short_press",
        top_fast_double: "remote_button_fast_double_press",
        top_fast_triple: "remote_button_fast_triple_press",
        top_fast_quadruple: "remote_button_fast_quadruple_press",
        bottom_press: "initial_switch_press",
        bottom_release: "remote_button_short_release",
        bottom_single: "remote_button_short_press",
        bottom_double: "remote_button_double_press",
        bottom_triple: "remote_button_triple_press",
        bottom_quadruple: "remote_button_quadruple_press",
        bottom_hold: "remote_button_long_press",
        bottom_hold_release: "remote_button_long_release",
        bottom_tap_known: "remote_button_tap_known",
        bottom_fast_single: "remote_button_fast_short_press",
        bottom_fast_double: "remote_button_fast_double_press",
        bottom_fast_triple: "remote_button_fast_triple_press",
        bottom_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-DIM1-Z",
      family: "dim1z",
      aliases: [
        "C4-DIM1-Z",
        "C4-DIM1-Z-B",
        "C4-DIM1-Z-W",
        "C4-DIM1-Z-AL",
        "DIMZ-1B1"
      ],
      description: "In-wall dimmer",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-SW120277",
      family: "sw120277",
      aliases: [
        "C4-SW120277",
        "C4-SW120277-B",
        "C4-SW120277-W"
      ],
      description: "On/off wall switch",
      actions: {
        top_press: "initial_switch_press",
        top_release: "remote_button_short_release",
        top_single: "remote_button_short_press",
        top_double: "remote_button_double_press",
        top_triple: "remote_button_triple_press",
        top_quadruple: "remote_button_quadruple_press",
        top_hold: "remote_button_long_press",
        top_hold_release: "remote_button_long_release",
        top_tap_known: "remote_button_tap_known",
        top_fast_single: "remote_button_fast_short_press",
        top_fast_double: "remote_button_fast_double_press",
        top_fast_triple: "remote_button_fast_triple_press",
        top_fast_quadruple: "remote_button_fast_quadruple_press",
        bottom_press: "initial_switch_press",
        bottom_release: "remote_button_short_release",
        bottom_single: "remote_button_short_press",
        bottom_double: "remote_button_double_press",
        bottom_triple: "remote_button_triple_press",
        bottom_quadruple: "remote_button_quadruple_press",
        bottom_hold: "remote_button_long_press",
        bottom_hold_release: "remote_button_long_release",
        bottom_tap_known: "remote_button_tap_known",
        bottom_fast_single: "remote_button_fast_short_press",
        bottom_fast_double: "remote_button_fast_double_press",
        bottom_fast_triple: "remote_button_fast_triple_press",
        bottom_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-FS1-Z",
      family: "fs1z",
      aliases: [
        "C4-FS1-Z"
      ],
      description: "Fireplace switch",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press"
      }
    },
    {
      model: "C4-4SF120",
      family: "fan",
      aliases: [
        "C4-4SF120"
      ],
      description: "4-speed fan controller",
      actions: {
        top_press: "initial_switch_press",
        top_release: "remote_button_short_release",
        top_single: "remote_button_short_press",
        top_double: "remote_button_double_press",
        top_triple: "remote_button_triple_press",
        top_quadruple: "remote_button_quadruple_press",
        top_hold: "remote_button_long_press",
        top_hold_release: "remote_button_long_release",
        top_tap_known: "remote_button_tap_known",
        top_fast_single: "remote_button_fast_short_press",
        top_fast_double: "remote_button_fast_double_press",
        top_fast_triple: "remote_button_fast_triple_press",
        top_fast_quadruple: "remote_button_fast_quadruple_press",
        high_press: "initial_switch_press",
        high_release: "remote_button_short_release",
        high_single: "remote_button_short_press",
        high_double: "remote_button_double_press",
        high_triple: "remote_button_triple_press",
        high_quadruple: "remote_button_quadruple_press",
        high_hold: "remote_button_long_press",
        high_hold_release: "remote_button_long_release",
        high_tap_known: "remote_button_tap_known",
        high_fast_single: "remote_button_fast_short_press",
        high_fast_double: "remote_button_fast_double_press",
        high_fast_triple: "remote_button_fast_triple_press",
        high_fast_quadruple: "remote_button_fast_quadruple_press",
        medium_high_press: "initial_switch_press",
        medium_high_release: "remote_button_short_release",
        medium_high_single: "remote_button_short_press",
        medium_high_double: "remote_button_double_press",
        medium_high_triple: "remote_button_triple_press",
        medium_high_quadruple: "remote_button_quadruple_press",
        medium_high_hold: "remote_button_long_press",
        medium_high_hold_release: "remote_button_long_release",
        medium_high_tap_known: "remote_button_tap_known",
        medium_high_fast_single: "remote_button_fast_short_press",
        medium_high_fast_double: "remote_button_fast_double_press",
        medium_high_fast_triple: "remote_button_fast_triple_press",
        medium_high_fast_quadruple: "remote_button_fast_quadruple_press",
        medium_low_press: "initial_switch_press",
        medium_low_release: "remote_button_short_release",
        medium_low_single: "remote_button_short_press",
        medium_low_double: "remote_button_double_press",
        medium_low_triple: "remote_button_triple_press",
        medium_low_quadruple: "remote_button_quadruple_press",
        medium_low_hold: "remote_button_long_press",
        medium_low_hold_release: "remote_button_long_release",
        medium_low_tap_known: "remote_button_tap_known",
        medium_low_fast_single: "remote_button_fast_short_press",
        medium_low_fast_double: "remote_button_fast_double_press",
        medium_low_fast_triple: "remote_button_fast_triple_press",
        medium_low_fast_quadruple: "remote_button_fast_quadruple_press",
        low_press: "initial_switch_press",
        low_release: "remote_button_short_release",
        low_single: "remote_button_short_press",
        low_double: "remote_button_double_press",
        low_triple: "remote_button_triple_press",
        low_quadruple: "remote_button_quadruple_press",
        low_hold: "remote_button_long_press",
        low_hold_release: "remote_button_long_release",
        low_tap_known: "remote_button_tap_known",
        low_fast_single: "remote_button_fast_short_press",
        low_fast_double: "remote_button_fast_double_press",
        low_fast_triple: "remote_button_fast_triple_press",
        low_fast_quadruple: "remote_button_fast_quadruple_press",
        off_press: "initial_switch_press",
        off_release: "remote_button_short_release",
        off_single: "remote_button_short_press",
        off_double: "remote_button_double_press",
        off_triple: "remote_button_triple_press",
        off_quadruple: "remote_button_quadruple_press",
        off_hold: "remote_button_long_press",
        off_hold_release: "remote_button_long_release",
        off_tap_known: "remote_button_tap_known",
        off_fast_single: "remote_button_fast_short_press",
        off_fast_double: "remote_button_fast_double_press",
        off_fast_triple: "remote_button_fast_triple_press",
        off_fast_quadruple: "remote_button_fast_quadruple_press"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press"
      }
    },
    {
      model: "LOZ-5S1-W",
      family: "outlet",
      aliases: [
        "loz-5s1-w",
        "LOZ-5S1-W"
      ],
      description: "Dual switched outlet",
      actions: {
        outlet_1_press: "initial_switch_press",
        outlet_1_release: "remote_button_short_release",
        outlet_1_single: "remote_button_short_press",
        outlet_1_double: "remote_button_double_press",
        outlet_1_triple: "remote_button_triple_press",
        outlet_1_quadruple: "remote_button_quadruple_press",
        outlet_1_hold: "remote_button_long_press",
        outlet_1_hold_release: "remote_button_long_release",
        outlet_1_tap_known: "remote_button_tap_known",
        outlet_1_fast_single: "remote_button_fast_short_press",
        outlet_1_fast_double: "remote_button_fast_double_press",
        outlet_1_fast_triple: "remote_button_fast_triple_press",
        outlet_1_fast_quadruple: "remote_button_fast_quadruple_press",
        outlet_2_press: "initial_switch_press",
        outlet_2_release: "remote_button_short_release",
        outlet_2_single: "remote_button_short_press",
        outlet_2_double: "remote_button_double_press",
        outlet_2_triple: "remote_button_triple_press",
        outlet_2_quadruple: "remote_button_quadruple_press",
        outlet_2_hold: "remote_button_long_press",
        outlet_2_hold_release: "remote_button_long_release",
        outlet_2_tap_known: "remote_button_tap_known",
        outlet_2_fast_single: "remote_button_fast_short_press",
        outlet_2_fast_double: "remote_button_fast_double_press",
        outlet_2_fast_triple: "remote_button_fast_triple_press",
        outlet_2_fast_quadruple: "remote_button_fast_quadruple_press"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press"
      }
    },
    {
      model: "LOZ-5D1-W",
      family: "outlet_dimmer",
      aliases: [
        "loz-5d1-w",
        "LOZ-5D1-W"
      ],
      description: "Dual dimmable outlet (untested)",
      actions: {
        outlet_1_press: "initial_switch_press",
        outlet_1_release: "remote_button_short_release",
        outlet_1_single: "remote_button_short_press",
        outlet_1_double: "remote_button_double_press",
        outlet_1_triple: "remote_button_triple_press",
        outlet_1_quadruple: "remote_button_quadruple_press",
        outlet_1_hold: "remote_button_long_press",
        outlet_1_hold_release: "remote_button_long_release",
        outlet_1_tap_known: "remote_button_tap_known",
        outlet_1_fast_single: "remote_button_fast_short_press",
        outlet_1_fast_double: "remote_button_fast_double_press",
        outlet_1_fast_triple: "remote_button_fast_triple_press",
        outlet_1_fast_quadruple: "remote_button_fast_quadruple_press",
        outlet_2_press: "initial_switch_press",
        outlet_2_release: "remote_button_short_release",
        outlet_2_single: "remote_button_short_press",
        outlet_2_double: "remote_button_double_press",
        outlet_2_triple: "remote_button_triple_press",
        outlet_2_quadruple: "remote_button_quadruple_press",
        outlet_2_hold: "remote_button_long_press",
        outlet_2_hold_release: "remote_button_long_release",
        outlet_2_tap_known: "remote_button_tap_known",
        outlet_2_fast_single: "remote_button_fast_short_press",
        outlet_2_fast_double: "remote_button_fast_double_press",
        outlet_2_fast_triple: "remote_button_fast_triple_press",
        outlet_2_fast_quadruple: "remote_button_fast_quadruple_press"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press"
      }
    },
    {
      model: "C4-V-ROSW120",
      family: "rosw120",
      aliases: [
        "C4-V-ROSW120"
      ],
      description: "Receptacle outlet switch (untested)",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press"
      }
    },
    {
      model: "C4-KC120277",
      family: "kc120277",
      aliases: [
        "C4-KC120277",
        "C4-KC120277-B",
        "C4-KC120277-W",
        "KPZ-6B1-C"
      ],
      description: "Configurable keypad",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_release: "remote_button_short_release",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        button_3_press: "initial_switch_press",
        button_3_release: "remote_button_short_release",
        button_3_single: "remote_button_short_press",
        button_3_double: "remote_button_double_press",
        button_3_triple: "remote_button_triple_press",
        button_3_quadruple: "remote_button_quadruple_press",
        button_3_hold: "remote_button_long_press",
        button_3_hold_release: "remote_button_long_release",
        button_3_tap_known: "remote_button_tap_known",
        button_3_fast_single: "remote_button_fast_short_press",
        button_3_fast_double: "remote_button_fast_double_press",
        button_3_fast_triple: "remote_button_fast_triple_press",
        button_3_fast_quadruple: "remote_button_fast_quadruple_press",
        button_4_press: "initial_switch_press",
        button_4_release: "remote_button_short_release",
        button_4_single: "remote_button_short_press",
        button_4_double: "remote_button_double_press",
        button_4_triple: "remote_button_triple_press",
        button_4_quadruple: "remote_button_quadruple_press",
        button_4_hold: "remote_button_long_press",
        button_4_hold_release: "remote_button_long_release",
        button_4_tap_known: "remote_button_tap_known",
        button_4_fast_single: "remote_button_fast_short_press",
        button_4_fast_double: "remote_button_fast_double_press",
        button_4_fast_triple: "remote_button_fast_triple_press",
        button_4_fast_quadruple: "remote_button_fast_quadruple_press",
        button_5_press: "initial_switch_press",
        button_5_release: "remote_button_short_release",
        button_5_single: "remote_button_short_press",
        button_5_double: "remote_button_double_press",
        button_5_triple: "remote_button_triple_press",
        button_5_quadruple: "remote_button_quadruple_press",
        button_5_hold: "remote_button_long_press",
        button_5_hold_release: "remote_button_long_release",
        button_5_tap_known: "remote_button_tap_known",
        button_5_fast_single: "remote_button_fast_short_press",
        button_5_fast_double: "remote_button_fast_double_press",
        button_5_fast_triple: "remote_button_fast_triple_press",
        button_5_fast_quadruple: "remote_button_fast_quadruple_press",
        button_6_press: "initial_switch_press",
        button_6_release: "remote_button_short_release",
        button_6_single: "remote_button_short_press",
        button_6_double: "remote_button_double_press",
        button_6_triple: "remote_button_triple_press",
        button_6_quadruple: "remote_button_quadruple_press",
        button_6_hold: "remote_button_long_press",
        button_6_hold_release: "remote_button_long_release",
        button_6_tap_known: "remote_button_tap_known",
        button_6_fast_single: "remote_button_fast_short_press",
        button_6_fast_double: "remote_button_fast_double_press",
        button_6_fast_triple: "remote_button_fast_triple_press",
        button_6_fast_quadruple: "remote_button_fast_quadruple_press",
        button_7_press: "initial_switch_press",
        button_7_release: "remote_button_short_release",
        button_7_single: "remote_button_short_press",
        button_7_double: "remote_button_double_press",
        button_7_triple: "remote_button_triple_press",
        button_7_quadruple: "remote_button_quadruple_press",
        button_7_hold: "remote_button_long_press",
        button_7_hold_release: "remote_button_long_release",
        button_7_tap_known: "remote_button_tap_known",
        button_7_fast_single: "remote_button_fast_short_press",
        button_7_fast_double: "remote_button_fast_double_press",
        button_7_fast_triple: "remote_button_fast_triple_press",
        button_7_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-KD120",
      family: "kd120",
      aliases: [
        "C4-KD120",
        "C4-KD277",
        "C4-KD240"
      ],
      description: "Keypad dimmer (untested)",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_release: "remote_button_short_release",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        button_3_press: "initial_switch_press",
        button_3_release: "remote_button_short_release",
        button_3_single: "remote_button_short_press",
        button_3_double: "remote_button_double_press",
        button_3_triple: "remote_button_triple_press",
        button_3_quadruple: "remote_button_quadruple_press",
        button_3_hold: "remote_button_long_press",
        button_3_hold_release: "remote_button_long_release",
        button_3_tap_known: "remote_button_tap_known",
        button_3_fast_single: "remote_button_fast_short_press",
        button_3_fast_double: "remote_button_fast_double_press",
        button_3_fast_triple: "remote_button_fast_triple_press",
        button_3_fast_quadruple: "remote_button_fast_quadruple_press",
        button_4_press: "initial_switch_press",
        button_4_release: "remote_button_short_release",
        button_4_single: "remote_button_short_press",
        button_4_double: "remote_button_double_press",
        button_4_triple: "remote_button_triple_press",
        button_4_quadruple: "remote_button_quadruple_press",
        button_4_hold: "remote_button_long_press",
        button_4_hold_release: "remote_button_long_release",
        button_4_tap_known: "remote_button_tap_known",
        button_4_fast_single: "remote_button_fast_short_press",
        button_4_fast_double: "remote_button_fast_double_press",
        button_4_fast_triple: "remote_button_fast_triple_press",
        button_4_fast_quadruple: "remote_button_fast_quadruple_press",
        button_5_press: "initial_switch_press",
        button_5_release: "remote_button_short_release",
        button_5_single: "remote_button_short_press",
        button_5_double: "remote_button_double_press",
        button_5_triple: "remote_button_triple_press",
        button_5_quadruple: "remote_button_quadruple_press",
        button_5_hold: "remote_button_long_press",
        button_5_hold_release: "remote_button_long_release",
        button_5_tap_known: "remote_button_tap_known",
        button_5_fast_single: "remote_button_fast_short_press",
        button_5_fast_double: "remote_button_fast_double_press",
        button_5_fast_triple: "remote_button_fast_triple_press",
        button_5_fast_quadruple: "remote_button_fast_quadruple_press",
        button_6_press: "initial_switch_press",
        button_6_release: "remote_button_short_release",
        button_6_single: "remote_button_short_press",
        button_6_double: "remote_button_double_press",
        button_6_triple: "remote_button_triple_press",
        button_6_quadruple: "remote_button_quadruple_press",
        button_6_hold: "remote_button_long_press",
        button_6_hold_release: "remote_button_long_release",
        button_6_tap_known: "remote_button_tap_known",
        button_6_fast_single: "remote_button_fast_short_press",
        button_6_fast_double: "remote_button_fast_double_press",
        button_6_fast_triple: "remote_button_fast_triple_press",
        button_6_fast_quadruple: "remote_button_fast_quadruple_press",
        button_7_press: "initial_switch_press",
        button_7_release: "remote_button_short_release",
        button_7_single: "remote_button_short_press",
        button_7_double: "remote_button_double_press",
        button_7_triple: "remote_button_triple_press",
        button_7_quadruple: "remote_button_quadruple_press",
        button_7_hold: "remote_button_long_press",
        button_7_hold_release: "remote_button_long_release",
        button_7_tap_known: "remote_button_tap_known",
        button_7_fast_single: "remote_button_fast_short_press",
        button_7_fast_double: "remote_button_fast_double_press",
        button_7_fast_triple: "remote_button_fast_triple_press",
        button_7_fast_quadruple: "remote_button_fast_quadruple_press",
        aux_top_press: "initial_switch_press",
        aux_top_release: "remote_button_short_release",
        aux_top_single: "remote_button_short_press",
        aux_top_double: "remote_button_double_press",
        aux_top_triple: "remote_button_triple_press",
        aux_top_quadruple: "remote_button_quadruple_press",
        aux_top_hold: "remote_button_long_press",
        aux_top_hold_release: "remote_button_long_release",
        aux_top_tap_known: "remote_button_tap_known",
        aux_top_fast_single: "remote_button_fast_short_press",
        aux_top_fast_double: "remote_button_fast_double_press",
        aux_top_fast_triple: "remote_button_fast_triple_press",
        aux_top_fast_quadruple: "remote_button_fast_quadruple_press",
        aux_bottom_press: "initial_switch_press",
        aux_bottom_release: "remote_button_short_release",
        aux_bottom_single: "remote_button_short_press",
        aux_bottom_double: "remote_button_double_press",
        aux_bottom_triple: "remote_button_triple_press",
        aux_bottom_quadruple: "remote_button_quadruple_press",
        aux_bottom_hold: "remote_button_long_press",
        aux_bottom_hold_release: "remote_button_long_release",
        aux_bottom_tap_known: "remote_button_tap_known",
        aux_bottom_fast_single: "remote_button_fast_short_press",
        aux_bottom_fast_double: "remote_button_fast_double_press",
        aux_bottom_fast_triple: "remote_button_fast_triple_press",
        aux_bottom_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-FPD120",
      family: "apd120",
      aliases: [
        "C4-FPD120"
      ],
      description: "Forward phase dimmer (as the APD120; untested)",
      actions: {
        top_press: "initial_switch_press",
        top_release: "remote_button_short_release",
        top_single: "remote_button_short_press",
        top_double: "remote_button_double_press",
        top_triple: "remote_button_triple_press",
        top_quadruple: "remote_button_quadruple_press",
        top_hold: "remote_button_long_press",
        top_hold_release: "remote_button_long_release",
        top_tap_known: "remote_button_tap_known",
        top_fast_single: "remote_button_fast_short_press",
        top_fast_double: "remote_button_fast_double_press",
        top_fast_triple: "remote_button_fast_triple_press",
        top_fast_quadruple: "remote_button_fast_quadruple_press",
        bottom_press: "initial_switch_press",
        bottom_release: "remote_button_short_release",
        bottom_single: "remote_button_short_press",
        bottom_double: "remote_button_double_press",
        bottom_triple: "remote_button_triple_press",
        bottom_quadruple: "remote_button_quadruple_press",
        bottom_hold: "remote_button_long_press",
        bottom_hold_release: "remote_button_long_release",
        bottom_tap_known: "remote_button_tap_known",
        bottom_fast_single: "remote_button_fast_short_press",
        bottom_fast_double: "remote_button_fast_double_press",
        bottom_fast_triple: "remote_button_fast_triple_press",
        bottom_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-KP2-Z",
      family: "kp2",
      aliases: [
        "C4-KP2-Z"
      ],
      description: "2-button keypad (untested)",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_release: "remote_button_short_release",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-KP3-Z",
      family: "kp3",
      aliases: [
        "KPZ-3B1",
        "C4-KP3-Z",
        "C4-KP3-Z-B",
        "C4-KP3-Z-W",
        "C4-KP3-Z-AL",
        "C4-KP3-Z-BL",
        "C4-KP3-Z-x"
      ],
      description: "3-button keypad",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_release: "remote_button_short_release",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        button_3_press: "initial_switch_press",
        button_3_release: "remote_button_short_release",
        button_3_single: "remote_button_short_press",
        button_3_double: "remote_button_double_press",
        button_3_triple: "remote_button_triple_press",
        button_3_quadruple: "remote_button_quadruple_press",
        button_3_hold: "remote_button_long_press",
        button_3_hold_release: "remote_button_long_release",
        button_3_tap_known: "remote_button_tap_known",
        button_3_fast_single: "remote_button_fast_short_press",
        button_3_fast_double: "remote_button_fast_double_press",
        button_3_fast_triple: "remote_button_fast_triple_press",
        button_3_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-KP6-Z",
      family: "kp6",
      aliases: [
        "KPZ-6B1",
        "C4-KP6-Z",
        "C4-KP6-Z-B",
        "C4-KP6-Z-W",
        "C4-KP6-Z-AL",
        "C4-KP6-Z-BL",
        "C4-KP6-Z-x"
      ],
      description: "6-button keypad",
      actions: {
        button_1_press: "initial_switch_press",
        button_1_release: "remote_button_short_release",
        button_1_single: "remote_button_short_press",
        button_1_double: "remote_button_double_press",
        button_1_triple: "remote_button_triple_press",
        button_1_quadruple: "remote_button_quadruple_press",
        button_1_hold: "remote_button_long_press",
        button_1_hold_release: "remote_button_long_release",
        button_1_tap_known: "remote_button_tap_known",
        button_1_fast_single: "remote_button_fast_short_press",
        button_1_fast_double: "remote_button_fast_double_press",
        button_1_fast_triple: "remote_button_fast_triple_press",
        button_1_fast_quadruple: "remote_button_fast_quadruple_press",
        button_2_press: "initial_switch_press",
        button_2_release: "remote_button_short_release",
        button_2_single: "remote_button_short_press",
        button_2_double: "remote_button_double_press",
        button_2_triple: "remote_button_triple_press",
        button_2_quadruple: "remote_button_quadruple_press",
        button_2_hold: "remote_button_long_press",
        button_2_hold_release: "remote_button_long_release",
        button_2_tap_known: "remote_button_tap_known",
        button_2_fast_single: "remote_button_fast_short_press",
        button_2_fast_double: "remote_button_fast_double_press",
        button_2_fast_triple: "remote_button_fast_triple_press",
        button_2_fast_quadruple: "remote_button_fast_quadruple_press",
        button_3_press: "initial_switch_press",
        button_3_release: "remote_button_short_release",
        button_3_single: "remote_button_short_press",
        button_3_double: "remote_button_double_press",
        button_3_triple: "remote_button_triple_press",
        button_3_quadruple: "remote_button_quadruple_press",
        button_3_hold: "remote_button_long_press",
        button_3_hold_release: "remote_button_long_release",
        button_3_tap_known: "remote_button_tap_known",
        button_3_fast_single: "remote_button_fast_short_press",
        button_3_fast_double: "remote_button_fast_double_press",
        button_3_fast_triple: "remote_button_fast_triple_press",
        button_3_fast_quadruple: "remote_button_fast_quadruple_press",
        button_4_press: "initial_switch_press",
        button_4_release: "remote_button_short_release",
        button_4_single: "remote_button_short_press",
        button_4_double: "remote_button_double_press",
        button_4_triple: "remote_button_triple_press",
        button_4_quadruple: "remote_button_quadruple_press",
        button_4_hold: "remote_button_long_press",
        button_4_hold_release: "remote_button_long_release",
        button_4_tap_known: "remote_button_tap_known",
        button_4_fast_single: "remote_button_fast_short_press",
        button_4_fast_double: "remote_button_fast_double_press",
        button_4_fast_triple: "remote_button_fast_triple_press",
        button_4_fast_quadruple: "remote_button_fast_quadruple_press",
        button_5_press: "initial_switch_press",
        button_5_release: "remote_button_short_release",
        button_5_single: "remote_button_short_press",
        button_5_double: "remote_button_double_press",
        button_5_triple: "remote_button_triple_press",
        button_5_quadruple: "remote_button_quadruple_press",
        button_5_hold: "remote_button_long_press",
        button_5_hold_release: "remote_button_long_release",
        button_5_tap_known: "remote_button_tap_known",
        button_5_fast_single: "remote_button_fast_short_press",
        button_5_fast_double: "remote_button_fast_double_press",
        button_5_fast_triple: "remote_button_fast_triple_press",
        button_5_fast_quadruple: "remote_button_fast_quadruple_press",
        button_6_press: "initial_switch_press",
        button_6_release: "remote_button_short_release",
        button_6_single: "remote_button_short_press",
        button_6_double: "remote_button_double_press",
        button_6_triple: "remote_button_triple_press",
        button_6_quadruple: "remote_button_quadruple_press",
        button_6_hold: "remote_button_long_press",
        button_6_hold_release: "remote_button_long_release",
        button_6_tap_known: "remote_button_tap_known",
        button_6_fast_single: "remote_button_fast_short_press",
        button_6_fast_double: "remote_button_fast_double_press",
        button_6_fast_triple: "remote_button_fast_triple_press",
        button_6_fast_quadruple: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      },
      eventTypes: {
        initial_switch_press: "initial_switch_press",
        remote_button_short_release: "remote_button_short_release",
        remote_button_short_press: "remote_button_short_press",
        remote_button_double_press: "remote_button_double_press",
        remote_button_triple_press: "remote_button_triple_press",
        remote_button_quadruple_press: "remote_button_quadruple_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_long_release: "remote_button_long_release",
        remote_button_tap_known: "remote_button_tap_known",
        remote_button_fast_short_press: "remote_button_fast_short_press",
        remote_button_fast_double_press: "remote_button_fast_double_press",
        remote_button_fast_triple_press: "remote_button_fast_triple_press",
        remote_button_fast_quadruple_press: "remote_button_fast_quadruple_press",
        led_notification_start: "led_notification_start",
        led_notification_end: "led_notification_end"
      }
    },
    {
      model: "C4-Z2IO-ZP",
      family: "z2io",
      aliases: [
        "C4-Z2IO-ZP"
      ],
      description: "IO / garage door module",
      actions: {
        contact_state_changed: "contact_state_changed",
        relay_state_changed: "relay_state_changed"
      },
      eventTypes: {
        contact_state_changed: "contact_state_changed",
        relay_state_changed: "relay_state_changed"
      }
    },
    {
      model: "C4-SR250B",
      family: "sr250",
      aliases: [
        "C4-SR250B",
        "C4-SR250"
      ],
      description: "47-key remote with LCD",
      actions: {
        list_press: "remote_button_short_press",
        list_hold: "remote_button_long_press",
        list_release: "remote_button_short_release",
        room_off_press: "remote_button_short_press",
        room_off_hold: "remote_button_long_press",
        room_off_release: "remote_button_short_release",
        watch_press: "remote_button_short_press",
        watch_hold: "remote_button_long_press",
        watch_release: "remote_button_short_release",
        listen_press: "remote_button_short_press",
        listen_hold: "remote_button_long_press",
        listen_release: "remote_button_short_release",
        page_up_press: "remote_button_short_press",
        page_up_hold: "remote_button_long_press",
        page_up_release: "remote_button_short_release",
        red_press: "remote_button_short_press",
        red_hold: "remote_button_long_press",
        red_release: "remote_button_short_release",
        green_press: "remote_button_short_press",
        green_hold: "remote_button_long_press",
        green_release: "remote_button_short_release",
        yellow_press: "remote_button_short_press",
        yellow_hold: "remote_button_long_press",
        yellow_release: "remote_button_short_release",
        blue_press: "remote_button_short_press",
        blue_hold: "remote_button_long_press",
        blue_release: "remote_button_short_release",
        control4_press: "remote_button_short_press",
        control4_hold: "remote_button_long_press",
        control4_release: "remote_button_short_release",
        page_down_press: "remote_button_short_press",
        page_down_hold: "remote_button_long_press",
        page_down_release: "remote_button_short_release",
        mute_press: "remote_button_short_press",
        mute_hold: "remote_button_long_press",
        mute_release: "remote_button_short_release",
        volume_down_press: "remote_button_short_press",
        volume_down_hold: "remote_button_long_press",
        volume_down_release: "remote_button_short_release",
        volume_up_press: "remote_button_short_press",
        volume_up_hold: "remote_button_long_press",
        volume_up_release: "remote_button_short_release",
        channel_up_press: "remote_button_short_press",
        channel_up_hold: "remote_button_long_press",
        channel_up_release: "remote_button_short_release",
        guide_press: "remote_button_short_press",
        guide_hold: "remote_button_long_press",
        guide_release: "remote_button_short_release",
        up_press: "remote_button_short_press",
        up_hold: "remote_button_long_press",
        up_release: "remote_button_short_release",
        down_press: "remote_button_short_press",
        down_hold: "remote_button_long_press",
        down_release: "remote_button_short_release",
        left_press: "remote_button_short_press",
        left_hold: "remote_button_long_press",
        left_release: "remote_button_short_release",
        right_press: "remote_button_short_press",
        right_hold: "remote_button_long_press",
        right_release: "remote_button_short_release",
        prev_press: "remote_button_short_press",
        prev_hold: "remote_button_long_press",
        prev_release: "remote_button_short_release",
        info_press: "remote_button_short_press",
        info_hold: "remote_button_long_press",
        info_release: "remote_button_short_release",
        menu_press: "remote_button_short_press",
        menu_hold: "remote_button_long_press",
        menu_release: "remote_button_short_release",
        cancel_press: "remote_button_short_press",
        cancel_hold: "remote_button_long_press",
        cancel_release: "remote_button_short_release",
        dvr_press: "remote_button_short_press",
        dvr_hold: "remote_button_long_press",
        dvr_release: "remote_button_short_release",
        skip_forward_press: "remote_button_short_press",
        skip_forward_hold: "remote_button_long_press",
        skip_forward_release: "remote_button_short_release",
        rewind_press: "remote_button_short_press",
        rewind_hold: "remote_button_long_press",
        rewind_release: "remote_button_short_release",
        pause_press: "remote_button_short_press",
        pause_hold: "remote_button_long_press",
        pause_release: "remote_button_short_release",
        fast_forward_press: "remote_button_short_press",
        fast_forward_hold: "remote_button_long_press",
        fast_forward_release: "remote_button_short_release",
        stop_press: "remote_button_short_press",
        stop_hold: "remote_button_long_press",
        stop_release: "remote_button_short_release",
        play_press: "remote_button_short_press",
        play_hold: "remote_button_long_press",
        play_release: "remote_button_short_release",
        digit_1_press: "remote_button_short_press",
        digit_1_hold: "remote_button_long_press",
        digit_1_release: "remote_button_short_release",
        digit_2_press: "remote_button_short_press",
        digit_2_hold: "remote_button_long_press",
        digit_2_release: "remote_button_short_release",
        digit_3_press: "remote_button_short_press",
        digit_3_hold: "remote_button_long_press",
        digit_3_release: "remote_button_short_release",
        digit_4_press: "remote_button_short_press",
        digit_4_hold: "remote_button_long_press",
        digit_4_release: "remote_button_short_release",
        digit_6_press: "remote_button_short_press",
        digit_6_hold: "remote_button_long_press",
        digit_6_release: "remote_button_short_release",
        digit_7_press: "remote_button_short_press",
        digit_7_hold: "remote_button_long_press",
        digit_7_release: "remote_button_short_release",
        digit_8_press: "remote_button_short_press",
        digit_8_hold: "remote_button_long_press",
        digit_8_release: "remote_button_short_release",
        digit_9_press: "remote_button_short_press",
        digit_9_hold: "remote_button_long_press",
        digit_9_release: "remote_button_short_release",
        star_press: "remote_button_short_press",
        star_hold: "remote_button_long_press",
        star_release: "remote_button_short_release",
        hash_press: "remote_button_short_press",
        hash_hold: "remote_button_long_press",
        hash_release: "remote_button_short_release",
        channel_down_press: "remote_button_short_press",
        channel_down_hold: "remote_button_long_press",
        channel_down_release: "remote_button_short_release",
        select_press: "remote_button_short_press",
        select_hold: "remote_button_long_press",
        select_release: "remote_button_short_release",
        skip_back_press: "remote_button_short_press",
        skip_back_hold: "remote_button_long_press",
        skip_back_release: "remote_button_short_release",
        record_press: "remote_button_short_press",
        record_hold: "remote_button_long_press",
        record_release: "remote_button_short_release",
        digit_5_press: "remote_button_short_press",
        digit_5_hold: "remote_button_long_press",
        digit_5_release: "remote_button_short_release",
        digit_0_press: "remote_button_short_press",
        digit_0_hold: "remote_button_long_press",
        digit_0_release: "remote_button_short_release",
        motion_wake: "motion_wake",
        menu_select: "menu_select",
        menu_cancel: "menu_cancel"
      },
      eventTypes: {
        remote_button_short_press: "remote_button_short_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_short_release: "remote_button_short_release",
        motion_wake: "remote_motion_wake",
        menu_select: "remote_menu_select",
        menu_cancel: "remote_menu_cancel"
      }
    },
    {
      model: "C4-SR260",
      family: "sr260",
      aliases: [
        "C4-SR260"
      ],
      description: "50-key remote with LCD",
      actions: {
        room_off_press: "remote_button_short_press",
        room_off_hold: "remote_button_long_press",
        room_off_release: "remote_button_short_release",
        watch_press: "remote_button_short_press",
        watch_hold: "remote_button_long_press",
        watch_release: "remote_button_short_release",
        control4_press: "remote_button_short_press",
        control4_hold: "remote_button_long_press",
        control4_release: "remote_button_short_release",
        listen_press: "remote_button_short_press",
        listen_hold: "remote_button_long_press",
        listen_release: "remote_button_short_release",
        list_press: "remote_button_short_press",
        list_hold: "remote_button_long_press",
        list_release: "remote_button_short_release",
        i_press: "remote_button_short_press",
        i_hold: "remote_button_long_press",
        i_release: "remote_button_short_release",
        ii_press: "remote_button_short_press",
        ii_hold: "remote_button_long_press",
        ii_release: "remote_button_short_release",
        iii_press: "remote_button_short_press",
        iii_hold: "remote_button_long_press",
        iii_release: "remote_button_short_release",
        guide_press: "remote_button_short_press",
        guide_hold: "remote_button_long_press",
        guide_release: "remote_button_short_release",
        page_up_press: "remote_button_short_press",
        page_up_hold: "remote_button_long_press",
        page_up_release: "remote_button_short_release",
        page_down_press: "remote_button_short_press",
        page_down_hold: "remote_button_long_press",
        page_down_release: "remote_button_short_release",
        prev_press: "remote_button_short_press",
        prev_hold: "remote_button_long_press",
        prev_release: "remote_button_short_release",
        volume_up_press: "remote_button_short_press",
        volume_up_hold: "remote_button_long_press",
        volume_up_release: "remote_button_short_release",
        up_press: "remote_button_short_press",
        up_hold: "remote_button_long_press",
        up_release: "remote_button_short_release",
        channel_up_press: "remote_button_short_press",
        channel_up_hold: "remote_button_long_press",
        channel_up_release: "remote_button_short_release",
        left_press: "remote_button_short_press",
        left_hold: "remote_button_long_press",
        left_release: "remote_button_short_release",
        select_press: "remote_button_short_press",
        select_hold: "remote_button_long_press",
        select_release: "remote_button_short_release",
        right_press: "remote_button_short_press",
        right_hold: "remote_button_long_press",
        right_release: "remote_button_short_release",
        volume_down_press: "remote_button_short_press",
        volume_down_hold: "remote_button_long_press",
        volume_down_release: "remote_button_short_release",
        down_press: "remote_button_short_press",
        down_hold: "remote_button_long_press",
        down_release: "remote_button_short_release",
        channel_down_press: "remote_button_short_press",
        channel_down_hold: "remote_button_long_press",
        channel_down_release: "remote_button_short_release",
        volume_mute_press: "remote_button_short_press",
        volume_mute_hold: "remote_button_long_press",
        volume_mute_release: "remote_button_short_release",
        info_press: "remote_button_short_press",
        info_hold: "remote_button_long_press",
        info_release: "remote_button_short_release",
        menu_press: "remote_button_short_press",
        menu_hold: "remote_button_long_press",
        menu_release: "remote_button_short_release",
        cancel_press: "remote_button_short_press",
        cancel_hold: "remote_button_long_press",
        cancel_release: "remote_button_short_release",
        reverse_press: "remote_button_short_press",
        reverse_hold: "remote_button_long_press",
        reverse_release: "remote_button_short_release",
        dvr_press: "remote_button_short_press",
        dvr_hold: "remote_button_long_press",
        dvr_release: "remote_button_short_release",
        forward_press: "remote_button_short_press",
        forward_hold: "remote_button_long_press",
        forward_release: "remote_button_short_release",
        skip_back_press: "remote_button_short_press",
        skip_back_hold: "remote_button_long_press",
        skip_back_release: "remote_button_short_release",
        play_press: "remote_button_short_press",
        play_hold: "remote_button_long_press",
        play_release: "remote_button_short_release",
        skip_forward_press: "remote_button_short_press",
        skip_forward_hold: "remote_button_long_press",
        skip_forward_release: "remote_button_short_release",
        record_press: "remote_button_short_press",
        record_hold: "remote_button_long_press",
        record_release: "remote_button_short_release",
        pause_press: "remote_button_short_press",
        pause_hold: "remote_button_long_press",
        pause_release: "remote_button_short_release",
        stop_press: "remote_button_short_press",
        stop_hold: "remote_button_long_press",
        stop_release: "remote_button_short_release",
        red_press: "remote_button_short_press",
        red_hold: "remote_button_long_press",
        red_release: "remote_button_short_release",
        green_press: "remote_button_short_press",
        green_hold: "remote_button_long_press",
        green_release: "remote_button_short_release",
        yellow_press: "remote_button_short_press",
        yellow_hold: "remote_button_long_press",
        yellow_release: "remote_button_short_release",
        blue_press: "remote_button_short_press",
        blue_hold: "remote_button_long_press",
        blue_release: "remote_button_short_release",
        digit_1_press: "remote_button_short_press",
        digit_1_hold: "remote_button_long_press",
        digit_1_release: "remote_button_short_release",
        digit_2_press: "remote_button_short_press",
        digit_2_hold: "remote_button_long_press",
        digit_2_release: "remote_button_short_release",
        digit_3_press: "remote_button_short_press",
        digit_3_hold: "remote_button_long_press",
        digit_3_release: "remote_button_short_release",
        digit_4_press: "remote_button_short_press",
        digit_4_hold: "remote_button_long_press",
        digit_4_release: "remote_button_short_release",
        digit_5_press: "remote_button_short_press",
        digit_5_hold: "remote_button_long_press",
        digit_5_release: "remote_button_short_release",
        digit_6_press: "remote_button_short_press",
        digit_6_hold: "remote_button_long_press",
        digit_6_release: "remote_button_short_release",
        digit_7_press: "remote_button_short_press",
        digit_7_hold: "remote_button_long_press",
        digit_7_release: "remote_button_short_release",
        digit_8_press: "remote_button_short_press",
        digit_8_hold: "remote_button_long_press",
        digit_8_release: "remote_button_short_release",
        digit_9_press: "remote_button_short_press",
        digit_9_hold: "remote_button_long_press",
        digit_9_release: "remote_button_short_release",
        star_press: "remote_button_short_press",
        star_hold: "remote_button_long_press",
        star_release: "remote_button_short_release",
        digit_0_press: "remote_button_short_press",
        digit_0_hold: "remote_button_long_press",
        digit_0_release: "remote_button_short_release",
        hash_press: "remote_button_short_press",
        hash_hold: "remote_button_long_press",
        hash_release: "remote_button_short_release",
        motion_wake: "motion_wake",
        menu_select: "menu_select",
        menu_cancel: "menu_cancel"
      },
      eventTypes: {
        remote_button_short_press: "remote_button_short_press",
        remote_button_long_press: "remote_button_long_press",
        remote_button_short_release: "remote_button_short_release",
        motion_wake: "remote_motion_wake",
        menu_select: "remote_menu_select",
        menu_cancel: "remote_menu_cancel"
      }
    }
  ],
  setKeys: {
    common: [
      "c4_send",
      "c4_get",
      "c4_raw",
      "c4_identify",
      "c4_model",
      "send_raw",
      "send_get"
    ],
    families: {
      apd120: [
        "state",
        "brightness",
        "transition",
        "on_transition",
        "off_transition",
        "set_ramp_rate",
        "set_on_ramp",
        "set_off_ramp",
        "set_on_off_ramps",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "min_brightness",
        "max_brightness",
        "default_on_brightness",
        "hold_ramp_up",
        "hold_ramp_down",
        "cold_start_level",
        "cold_start_time",
        "top_button_behaviour",
        "bottom_button_behaviour",
        "led_top_on_color",
        "led_top_off_color",
        "led_top_mode",
        "led_bottom_on_color",
        "led_bottom_off_color",
        "led_bottom_mode",
        "led_brightness",
        "led_transition",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "ambient_light",
        "power",
        "voltage",
        "current",
        "power_apparent",
        "power_factor",
        "energy",
        "multiclick_time_1",
        "multiclick_time_2",
        "multiclick_time_3",
        "tx_power",
        "reboot"
      ],
      dim1z: [
        "state",
        "brightness",
        "transition",
        "on_transition",
        "off_transition",
        "set_ramp_rate",
        "set_on_ramp",
        "set_off_ramp",
        "set_on_off_ramps",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "min_brightness",
        "max_brightness",
        "default_on_brightness",
        "hold_ramp_up",
        "hold_ramp_down",
        "cold_start_level",
        "cold_start_time",
        "paddle_local_control",
        "led_top_on_color",
        "led_top_off_color",
        "led_bottom_on_color",
        "led_bottom_off_color",
        "led_brightness",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "reboot"
      ],
      sw120277: [
        "state",
        "paddle_local_control",
        "top_button_behaviour",
        "bottom_button_behaviour",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "led_top_on_color",
        "led_top_off_color",
        "led_top_mode",
        "led_bottom_on_color",
        "led_bottom_off_color",
        "led_bottom_mode",
        "led_brightness",
        "led_transition",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "ambient_light",
        "power",
        "voltage",
        "current",
        "power_apparent",
        "power_factor",
        "energy",
        "multiclick_time_1",
        "multiclick_time_2",
        "multiclick_time_3",
        "tx_power"
      ],
      fs1z: [
        "state"
      ],
      fan: [
        "state",
        "speed",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on"
      ],
      outlet: [
        "state"
      ],
      outlet_dimmer: [
        "state",
        "brightness",
        "transition"
      ],
      rosw120: [
        "state"
      ],
      kc120277: [
        "led_brightness",
        "led_transition",
        "led_1_idle_color",
        "led_1_pressed_color",
        "led_1_mode",
        "led_1_bound",
        "led_2_idle_color",
        "led_2_pressed_color",
        "led_2_mode",
        "led_2_bound",
        "led_3_idle_color",
        "led_3_pressed_color",
        "led_3_mode",
        "led_3_bound",
        "led_4_idle_color",
        "led_4_pressed_color",
        "led_4_mode",
        "led_4_bound",
        "led_5_idle_color",
        "led_5_pressed_color",
        "led_5_mode",
        "led_5_bound",
        "led_6_idle_color",
        "led_6_pressed_color",
        "led_6_mode",
        "led_6_bound",
        "led_7_idle_color",
        "led_7_pressed_color",
        "led_7_mode",
        "led_7_bound",
        "led_8_idle_color",
        "led_8_pressed_color",
        "led_8_mode",
        "led_8_bound",
        "led_9_idle_color",
        "led_9_pressed_color",
        "led_9_mode",
        "led_9_bound",
        "led_10_idle_color",
        "led_10_pressed_color",
        "led_10_mode",
        "led_10_bound",
        "led_11_idle_color",
        "led_11_pressed_color",
        "led_11_mode",
        "led_11_bound",
        "led_12_idle_color",
        "led_12_pressed_color",
        "led_12_mode",
        "led_12_bound",
        "backlight_color",
        "backlight_brightness",
        "ambient_light",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "multiclick_time_1",
        "multiclick_time_2",
        "multiclick_time_3",
        "tx_power",
        "reboot"
      ],
      kd120: [
        "state",
        "brightness",
        "transition",
        "on_transition",
        "off_transition",
        "set_ramp_rate",
        "set_on_ramp",
        "set_off_ramp",
        "set_on_off_ramps",
        "min_brightness",
        "max_brightness",
        "default_on_brightness",
        "hold_ramp_up",
        "hold_ramp_down",
        "cold_start_level",
        "cold_start_time",
        "led_brightness",
        "led_transition",
        "led_1_idle_color",
        "led_1_pressed_color",
        "led_1_mode",
        "led_1_bound",
        "led_2_idle_color",
        "led_2_pressed_color",
        "led_2_mode",
        "led_2_bound",
        "led_3_idle_color",
        "led_3_pressed_color",
        "led_3_mode",
        "led_3_bound",
        "led_4_idle_color",
        "led_4_pressed_color",
        "led_4_mode",
        "led_4_bound",
        "led_5_idle_color",
        "led_5_pressed_color",
        "led_5_mode",
        "led_5_bound",
        "led_6_idle_color",
        "led_6_pressed_color",
        "led_6_mode",
        "led_6_bound",
        "led_7_idle_color",
        "led_7_pressed_color",
        "led_7_mode",
        "led_7_bound",
        "led_8_idle_color",
        "led_8_pressed_color",
        "led_8_mode",
        "led_8_bound",
        "led_9_idle_color",
        "led_9_pressed_color",
        "led_9_mode",
        "led_9_bound",
        "led_10_idle_color",
        "led_10_pressed_color",
        "led_10_mode",
        "led_10_bound",
        "led_11_idle_color",
        "led_11_pressed_color",
        "led_11_mode",
        "led_11_bound",
        "led_12_idle_color",
        "led_12_pressed_color",
        "led_12_mode",
        "led_12_bound",
        "backlight_color",
        "backlight_brightness",
        "ambient_light",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "multiclick_time_1",
        "multiclick_time_2",
        "multiclick_time_3",
        "tx_power",
        "button_position_1_behaviour",
        "button_position_2_behaviour",
        "button_position_3_behaviour",
        "button_position_4_behaviour",
        "button_position_5_behaviour",
        "button_position_6_behaviour",
        "button_position_7_behaviour",
        "power",
        "voltage",
        "current",
        "power_apparent",
        "power_factor",
        "energy"
      ],
      kp2: [
        "led_brightness",
        "led_transition",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "button_1_idle_color",
        "button_1_pressed_color",
        "button_2_idle_color",
        "button_2_pressed_color"
      ],
      kp3: [
        "led_brightness",
        "led_transition",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "button_1_idle_color",
        "button_1_pressed_color",
        "button_2_idle_color",
        "button_2_pressed_color",
        "button_3_idle_color",
        "button_3_pressed_color"
      ],
      kp6: [
        "led_brightness",
        "led_transition",
        "led_effect",
        "led_status",
        "led_stop",
        "led_refresh",
        "set_led_color",
        "set_led_mode",
        "set_led_all_same_color",
        "set_all_led_modes",
        "set_led_single_on",
        "button_1_idle_color",
        "button_1_pressed_color",
        "button_2_idle_color",
        "button_2_pressed_color",
        "button_3_idle_color",
        "button_3_pressed_color",
        "button_4_idle_color",
        "button_4_pressed_color",
        "button_5_idle_color",
        "button_5_pressed_color",
        "button_6_idle_color",
        "button_6_pressed_color"
      ],
      z2io: [
        "relay_1",
        "relay_2",
        "relay_1_pulse",
        "relay_2_pulse",
        "pulse_duration",
        "io_mode",
        "poll",
        "temperature",
        "humidity",
        "external_temperature"
      ],
      sr250: [
        "room_name",
        "active_source",
        "set_room_info",
        "show_list",
        "close_list",
        "display_message",
        "display_icon",
        "gi_icon",
        "gi_max_items",
        "gi_reply_ep",
        "gi_template",
        "gi_item_template"
      ],
      sr260: [
        "room_name",
        "active_source",
        "set_room_info",
        "show_list",
        "close_list",
        "display_message",
        "display_icon",
        "gi_icon",
        "gi_max_items",
        "gi_reply_ep",
        "gi_template",
        "gi_item_template",
        "show_message",
        "text_color",
        "beep",
        "backlight",
        "awake_time",
        "volume_bar"
      ]
    }
  },
  setFields: {
    show_list: [
      "title",
      "items",
      "selected_index",
      "tag"
    ]
  },
  problems: [
    "no_radio",
    "interview_hook",
    "ping_hook",
    "converter_missing",
    "converter_api",
    "no_frames",
    "sends_failing",
    "devices_unreachable"
  ],
  events: [
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: false,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_fast_double",
      button: "button_1",
      gesture: "fast_double",
      command: "remote_button_fast_double_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_1_double",
      button: "button_1",
      gesture: "double",
      command: "remote_button_double_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_2_press",
      button: "button_2",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_2_hold",
      button: "button_2",
      gesture: "hold",
      command: "remote_button_long_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2a",
      device: "name_6e2a",
      model: "KPZ-3B1",
      action: "button_2_hold_release",
      button: "button_2",
      gesture: "hold_release",
      command: "remote_button_long_release",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_fast_double",
      button: "button_1",
      gesture: "fast_double",
      command: "remote_button_fast_double_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2b",
      device: "name_6e2b",
      model: "C4-DIM1-Z",
      action: "button_1_double",
      button: "button_1",
      gesture: "double",
      command: "remote_button_double_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: false,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_release",
      button: "button_1",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_fast_double",
      button: "button_1",
      gesture: "fast_double",
      command: "remote_button_fast_double_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_1_double",
      button: "button_1",
      gesture: "double",
      command: "remote_button_double_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_2_press",
      button: "button_2",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_2_hold",
      button: "button_2",
      gesture: "hold",
      command: "remote_button_long_press",
      button_id: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000006e2c",
      device: "name_6e2c",
      model: "C4-KC120277",
      action: "button_2_hold_release",
      button: "button_2",
      gesture: "hold_release",
      command: "remote_button_long_release",
      button_id: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_press",
      button: "top",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_release",
      button: "top",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_fast_single",
      button: "top",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 1,
      known_taps: false,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_single",
      button: "top",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_press",
      button: "top",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_release",
      button: "top",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_tap_known",
      button: "top",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 1,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_fast_single",
      button: "top",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 1,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_single",
      button: "top",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_press",
      button: "top",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_release",
      button: "top",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_tap_known",
      button: "top",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 1,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_press",
      button: "top",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_release",
      button: "top",
      gesture: "release",
      command: "remote_button_short_release",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_tap_known",
      button: "top",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 1,
      tap_index: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_fast_double",
      button: "top",
      gesture: "fast_double",
      command: "remote_button_fast_double_press",
      button_id: 1,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "top_double",
      button: "top",
      gesture: "double",
      command: "remote_button_double_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "bottom_press",
      button: "bottom",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 5,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "bottom_hold",
      button: "bottom",
      gesture: "hold",
      command: "remote_button_long_press",
      button_id: 5,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff000000d120",
      device: "name_d120",
      model: "C4-APD120",
      action: "bottom_hold_release",
      button: "bottom",
      gesture: "hold_release",
      command: "remote_button_long_release",
      button_id: 5,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_fast_single",
      button: "button_1",
      gesture: "fast_single",
      command: "remote_button_fast_short_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_single",
      button: "button_1",
      gesture: "single",
      command: "remote_button_short_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_press",
      button: "button_1",
      gesture: "press",
      command: "initial_switch_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_tap_known",
      button: "button_1",
      gesture: "tap_known",
      command: "remote_button_tap_known",
      button_id: 0,
      tap_index: 2,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_fast_double",
      button: "button_1",
      gesture: "fast_double",
      command: "remote_button_fast_double_press",
      button_id: 0,
      known_taps: true,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_1_double",
      button: "button_1",
      gesture: "double",
      command: "remote_button_double_press",
      button_id: 0,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_2_hold",
      button: "button_2",
      gesture: "hold",
      command: "remote_button_long_press",
      button_id: 1,
      base: "zigbee2mqtt"
    },
    {
      ieee: "0x000fff0000001001",
      device: "name_1001",
      model: "C4-FS1-Z",
      action: "button_2_hold_release",
      button: "button_2",
      gesture: "hold_release",
      command: "remote_button_long_release",
      button_id: 1,
      base: "zigbee2mqtt"
    }
  ],
  remoteRuns: {
    sr250_key_press_hold_release: [
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0001 sa c4.zr.bb 0d 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "volume_up_press",
            button: "volume_up",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 13
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0002 sa c4.zr.bh 0d 0000 0000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "volume_up_hold",
            button: "volume_up",
            gesture: "hold",
            command: "remote_button_long_press",
            button_id: 13
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0003 sa c4.zr.be 0d 0000 0000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "volume_up_release",
            button: "volume_up",
            gesture: "release",
            command: "remote_button_short_release",
            button_id: 13
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0004 sa c4.zr.bb 0c 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "volume_up_press",
            button: "volume_up",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 12
          }
        ]
      }
    ],
    sr260_key_press_and_wake: [
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0001 sa c4.zr.bb 10 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "select_press",
            button: "select",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 16
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0002 sa c4.zr.mot",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "motion_wake",
            command: "motion_wake"
          }
        ]
      }
    ],
    sr250_watch_menu: [
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0001 sa c4.zr.bb 02 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "watch_press",
            button: "watch",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 2
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0002 sa c4.zr.bb 0d 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "volume_up_press",
            button: "volume_up",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 13
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0003 sa c4.ln.is 0002 0002",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "menu_select",
            command: "menu_select",
            list_id: 2,
            selected_index: 2,
            item: null,
            title: "",
            tag: ""
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0004 sa c4.ln.cn 0002 0000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "menu_cancel",
            command: "menu_cancel",
            list_id: 2,
            selected_index: 0,
            title: "",
            tag: ""
          }
        ]
      }
    ],
    sr260_watch_menu: [
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0001 sa c4.zr.bb 01 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "watch_press",
            button: "watch",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 1
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0002 sa c4.zr.bb 0d 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "up_press",
            button: "up",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 13
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0003 sa c4.ln.is 0002 0002",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_select",
            command: "menu_select",
            list_id: 2,
            selected_index: 2,
            item: null,
            title: "",
            tag: ""
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0004 sa c4.ln.cn 0002 0000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_cancel",
            command: "menu_cancel",
            list_id: 2,
            selected_index: 0,
            title: "",
            tag: ""
          }
        ]
      }
    ],
    sr260_pick_from_list: [
      {
        ieee: "0x000fff00000000e2",
        showList: {
          title: "Scenes",
          items: [
            "Movie",
            "Dinner"
          ]
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0001 sa c4.ln.is 0002 0001",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_select",
            command: "menu_select",
            list_id: 2,
            selected_index: 1,
            item: "Dinner",
            title: "Scenes",
            tag: ""
          }
        ]
      }
    ],
    sr260_tagged_menu_and_sub_menu: [
      {
        ieee: "0x000fff00000000e2",
        showList: {
          title: "Lights",
          items: [
            "Lamp",
            "Ceiling"
          ],
          tag: "menu_2"
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0001 sa c4.ln.is 0002 0000",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_select",
            command: "menu_select",
            list_id: 2,
            selected_index: 0,
            item: "Lamp",
            title: "Lights",
            tag: "menu_2"
          }
        ]
      },
      {
        ieee: "0x000fff00000000e2",
        showList: {
          title: "Lamp",
          items: [
            "Off",
            "50%",
            "100%"
          ],
          tag: "levels:light.lamp"
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0002 sa c4.ln.is 0003 0001",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_select",
            command: "menu_select",
            list_id: 3,
            selected_index: 1,
            item: "50%",
            title: "Lamp",
            tag: "levels:light.lamp"
          }
        ]
      }
    ],
    sr250_tagged_menu_page_and_cancel: [
      {
        ieee: "0x000fff00000000e1",
        showList: {
          title: "Scenes",
          items: [
            "One",
            "Two",
            "Three",
            "Four",
            "Five",
            "Six",
            "Seven"
          ],
          tag: "menu_1"
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0001 sa c4.zr.bb 0a 0000 0000 00000000",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "page_down_press",
            button: "page_down",
            gesture: "press",
            command: "remote_button_short_press",
            button_id: 10
          }
        ]
      },
      {
        ieee: "0x000fff00000000e1",
        frame: "0t0002 sa c4.ln.cn 0003 0005",
        published: [
          {
            ieee: "0x000fff00000000e1",
            device: "dev0",
            model: "C4-SR250B",
            action: "menu_cancel",
            command: "menu_cancel",
            list_id: 3,
            selected_index: 5,
            title: "Scenes",
            tag: "menu_1"
          }
        ]
      }
    ],
    sr260_pick_from_replaced_list: [
      {
        ieee: "0x000fff00000000e2",
        showList: {
          title: "Scenes",
          items: [
            "Movie",
            "Dinner"
          ],
          tag: "menu_1"
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e2",
        showList: {
          title: "Watch",
          items: [
            "YouTube",
            "Netflix"
          ],
          tag: "menu_2"
        },
        published: []
      },
      {
        ieee: "0x000fff00000000e2",
        frame: "0t0001 sa c4.ln.is 0002 0001",
        published: [
          {
            ieee: "0x000fff00000000e2",
            device: "dev1",
            model: "C4-SR260",
            action: "menu_select",
            command: "menu_select",
            list_id: 2,
            selected_index: 1,
            item: null,
            title: "",
            tag: ""
          }
        ]
      }
    ]
  }
};

// src/model/led-alert.ts
var ALERT_BLUEPRINT = "c4_kp_led_notify";
function isLedAlertPath(path4) {
  return /(^|\/)c4_kp_led_notify\.yaml$/.test(path4);
}
var INPUT = {
  devices: "keypads",
  watch: "watch_entities",
  state: "trigger_to",
  hold: "hold",
  buttons: "buttons",
  effect: "effect",
  color: "color",
  speed: "speed",
  count: "count",
  leadIn: "lead_in",
  duration: "duration",
  brightness: "brightness",
  nightBrightness: "night_brightness",
  night: "night_entity",
  priority: "priority",
  mute: "mute_entity"
};
var same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var list = (v) => Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : [];
var number = (v, fallback) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
function effective2(inputs, catalogue2, key) {
  return key in inputs ? inputs[key] : catalogue2.inputs.get(key)?.default;
}
function readAlert(inputs, catalogue2) {
  const v = (field) => effective2(inputs, catalogue2, INPUT[field]);
  const night = v("night");
  return {
    devices: list(v("devices")),
    watch: list(v("watch")),
    state: v("state") === null || v("state") === void 0 ? "" : String(v("state")),
    hold: v("hold") === "cycles" ? "cycles" : "until_clear",
    buttons: String(v("buttons") ?? "all"),
    effect: String(v("effect") ?? "blink"),
    color: String(v("color") ?? "white"),
    speed: number(v("speed"), 800),
    count: number(v("count"), 3),
    leadIn: number(v("leadIn"), 0),
    duration: number(v("duration"), 0),
    brightness: number(v("brightness"), 100),
    nightBrightness: number(v("nightBrightness"), 0),
    night: typeof night === "string" ? night : list(night)[0] ?? "",
    priority: number(v("priority"), 10),
    mute: list(v("mute"))
  };
}
function inputValue(field, alert) {
  if (field === "night") return alert.night ? alert.night : [];
  return alert[field];
}
function writeAlert(alert, base, catalogue2) {
  const out = structuredClone(base);
  for (const field of Object.keys(INPUT)) {
    const key = INPUT[field];
    const next = inputValue(field, alert);
    if (!same2(next, effective2(base, catalogue2, key))) out[key] = structuredClone(next);
  }
  return out;
}
function alertProblems(alert) {
  const problems = [];
  if (alert.devices.length === 0) problems.push("Pick a device to show it on.");
  if (alert.watch.length === 0) problems.push("Pick what it watches.");
  if (alert.hold === "until_clear" && !alert.state.trim()) problems.push("Say which state shows it.");
  if (!alert.buttons.trim()) problems.push("Pick its LEDs.");
  return problems;
}
function alertButtons(text2, model) {
  const tokens = text2.replace(/,/g, " ").split(/\s+/).map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) return null;
  if (tokens.some((t) => t === "all" || t === "*")) return "all";
  const out = /* @__PURE__ */ new Set();
  for (const t of tokens) {
    const named = /^button_([1-9]\d*)$/.exec(t);
    if (named) out.add(Number(named[1]));
    else if (t === "top") out.add(1);
    else if (t === "bottom") out.add(2);
    else if (/^[1-9]\d*$/.test(t) && !HAS_KEYCAPS.has(model)) out.add(Number(t));
    else return null;
  }
  return [...out].sort((a, b) => a - b);
}
function colourName(color) {
  if (color.startsWith("#")) return color;
  const words = color.replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : color;
}

// src/model/alert-preview.ts
var isOn = (states, entity) => states[entity]?.state === "on";
var whole = (n, fallback) => Number.isFinite(n) ? Math.trunc(n) : fallback;
function alertHolds(a, states) {
  const { alert } = a;
  if (!a.enabled || alert.hold !== "until_clear") return false;
  if (alert.mute.some((e) => isOn(states, e))) return false;
  return alert.watch.some((e) => states[e] !== void 0 && states[e].state === alert.state);
}
function alertBrightness(alert, states) {
  const night = whole(alert.nightBrightness, 0);
  return alert.night !== "" && isOn(states, alert.night) && night > 0 ? night : whole(alert.brightness, 100);
}
function alertColour(color) {
  const text2 = color.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const name = text2.replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
  if (name !== "Off" && PALETTE[name]) return name;
  const hex2 = text2.replace(/^#/, "");
  if (/^[0-9a-f]{3}$/.test(hex2)) return `#${[...hex2].map((c) => c + c).join("")}`;
  return /^[0-9a-f]{6}$/.test(hex2) ? `#${hex2}` : "White";
}
function shownAlert(alerts, states, model) {
  const holding = alerts.filter((a) => alertHolds(a, states));
  if (holding.length === 0) return null;
  const priority = (a) => Math.min(255, Math.max(0, whole(a.alert.priority, 10)));
  const top = Math.max(...holding.map(priority));
  const [first, ...tied] = holding.filter((a) => priority(a) === top).sort((x, y) => x.alias.localeCompare(y.alias));
  const { alert } = first;
  return {
    name: first.alias,
    effect: alert.effect,
    colour: alertColour(alert.color),
    colourWord: colourName(alert.color).toLowerCase(),
    speed: alert.speed,
    brightness: alertBrightness(alert, states),
    buttons: alertButtons(alert.buttons, model),
    leds: alert.buttons,
    tied: tied.map((a) => a.alias),
    behind: holding.filter((a) => priority(a) < top).map((a) => a.alias).sort((x, y) => x.localeCompare(y))
  };
}
var EFFECT_WORD = {
  blink: "blinking",
  pulse: "pulsing",
  breathe: "breathing",
  strobe: "strobing",
  chase: "chasing",
  bounce: "bouncing",
  fill: "filling",
  alternate: "alternating"
};
var listWords = (words) => words.length <= 1 ? words[0] ?? "" : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
function shownWords(shown, labels) {
  const look = shown.effect === "rainbow" ? "a rainbow" : EFFECT_WORD[shown.effect] ? `${EFFECT_WORD[shown.effect]} ${shown.colourWord}` : shown.colourWord;
  const where = shown.buttons === "all" ? "every LED" : shown.buttons === null ? `LEDs ${shown.leds} (numbered by slot, so not drawn)` : listWords(shown.buttons.map((n) => labels[n - 1] ?? `Button ${n}`));
  const tied = shown.tied.length ? ` ${listWords(shown.tied)} ${shown.tied.length === 1 ? "has" : "have"} the same priority: the device shows whichever came last.` : "";
  const behind = shown.behind.length ? ` Behind it: ${listWords(shown.behind)}.` : "";
  return `${shown.name} is showing: ${look} on ${where}.${tied}${behind}`;
}

// src/model/device-config.ts
var BUTTONS = 6;
var BUTTON_FIELDS = [
  "targets",
  "mode",
  "hold",
  "hold_style",
  "action",
  "double",
  "triple",
  "quad",
  "room_night",
  "led",
  "watch",
  "on",
  "off",
  "night_on",
  "night_off"
];
var DEVICE_INPUTS = ["c4_device", "room_extra"];
var ACTION_FIELDS = /* @__PURE__ */ new Set(["action", "double", "triple", "quad"]);
var MODEL_FIELD = {
  targets: "targets",
  mode: "mode",
  hold: "hold",
  hold_style: "holdStyle",
  action: "tap",
  double: "double",
  triple: "triple",
  quad: "quad",
  room_night: "roomNight",
  led: "led",
  watch: "watch",
  on: "on",
  off: "off",
  night_on: "nightOn",
  night_off: "nightOff"
};
var isRecord5 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var LIST_FIELDS = /* @__PURE__ */ new Set(["targets", "led", "watch"]);
var entityList = (x) => Array.isArray(x) ? x.filter((e) => typeof e === "string") : typeof x === "string" && x ? [x] : [];
var same3 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function buttonField(key) {
  const m = /^b(\d+)_(.+)$/.exec(key);
  if (!m) return void 0;
  return BUTTON_FIELDS.includes(m[2]) && Number(m[1]) <= BUTTONS ? m[2] : null;
}
function effective3(inputs, input) {
  return input.key in inputs ? inputs[input.key] : input.default;
}
function readConfig(inputs, catalogue2) {
  const value = (key) => {
    const input = catalogue2.inputs.get(key);
    return structuredClone(input ? effective3(inputs, input) : inputs[key]);
  };
  const buttons = [];
  for (let n = 1; n <= BUTTONS; n++) {
    const b = {};
    for (const f of BUTTON_FIELDS) {
      const v = value(`b${n}_${f}`);
      b[MODEL_FIELD[f]] = ACTION_FIELDS.has(f) ? readAction(v) : LIST_FIELDS.has(f) ? entityList(v) : v;
    }
    buttons.push(b);
  }
  const settings = {};
  for (const input of catalogue2.inputs.values())
    if (buttonField(input.key) === void 0 && !DEVICE_INPUTS.includes(input.key)) settings[input.key] = value(input.key);
  return { device: value("c4_device") ?? null, roomExtra: entityList(value("room_extra")), buttons, settings };
}
function writeConfig(config, base, catalogue2) {
  const out = structuredClone(base);
  const put = (input, next) => {
    const field = buttonField(input.key);
    const isList = input.key === "room_extra" || !!field && LIST_FIELDS.has(field);
    const now = effective3(base, input);
    if (!same3(next, isList ? entityList(now) : now)) out[input.key] = structuredClone(next);
  };
  for (const input of catalogue2.inputs.values()) {
    const field = buttonField(input.key);
    if (field === null) continue;
    if (field !== void 0) {
      const b = config.buttons[Number(/^b(\d+)_/.exec(input.key)?.[1]) - 1];
      if (!b) continue;
      const v = b[MODEL_FIELD[field]];
      put(input, ACTION_FIELDS.has(field) ? writeAction(v) : v);
    } else if (input.key === "c4_device") put(input, config.device);
    else if (input.key === "room_extra") put(input, config.roomExtra);
    else if (input.key in config.settings) put(input, config.settings[input.key]);
  }
  return out;
}
function readAction(value) {
  if (Array.isArray(value) && value.length === 0) return { kind: "none" };
  const lights = readScene(value);
  if (lights && same3(writeScene(lights), value)) return { kind: "scene", lights };
  return { kind: "yaml", value };
}
function writeAction(action) {
  if (action.kind === "none") return [];
  if (action.kind === "scene") return writeScene(action.lights);
  return action.value;
}
function readScene(value) {
  if (!Array.isArray(value) || value.length !== 1 || !isRecord5(value[0]) || (value[0].action ?? value[0].service) !== "scene.apply") return void 0;
  const entities2 = isRecord5(value[0].data) ? value[0].data.entities : void 0;
  if (!isRecord5(entities2) || Object.keys(entities2).length === 0) return void 0;
  const stateOf2 = (s) => s === true || s === "on" ? "on" : s === false || s === "off" ? "off" : void 0;
  const lights = [];
  for (const [entity, spec] of Object.entries(entities2)) {
    const state = stateOf2(isRecord5(spec) ? spec.state : spec);
    if (state === void 0) return void 0;
    const light = { entity, state };
    if (isRecord5(spec) && typeof spec.brightness === "number") light.brightness = spec.brightness;
    if (isRecord5(spec) && typeof spec.brightness_pct === "number") light.brightness_pct = spec.brightness_pct;
    lights.push(light);
  }
  return lights;
}
function writeScene(lights) {
  const entities2 = {};
  for (const { entity, state, brightness, brightness_pct } of lights) {
    if (brightness === void 0 && brightness_pct === void 0) entities2[entity] = state;
    else entities2[entity] = { state, ...brightness !== void 0 ? { brightness } : {}, ...brightness_pct !== void 0 ? { brightness_pct } : {} };
  }
  return [{ action: "scene.apply", data: { entities: entities2 } }];
}
function holdTargets(config, n) {
  const b = config.buttons[n - 1];
  if (!b) return [];
  return b.mode === "room_off" || b.mode === "room_master" ? [...config.buttons.flatMap((x) => x.targets), ...config.roomExtra] : b.targets;
}
function holdWorks(config, n) {
  const targets = holdTargets(config, n);
  if (targets.some((e) => e.startsWith("light."))) return "lights";
  return targets.some((e) => e.startsWith("fan.")) ? "fan" : "nothing";
}
function sceneProblems(b) {
  if (b.mode !== "scene") return [];
  const problems = [];
  const lights = b.tap.kind === "scene" ? b.tap.lights.map((l) => l.entity) : (readScene(b.tap.kind === "yaml" ? b.tap.value : void 0) ?? []).map((l) => l.entity);
  if (lights.length === 0) problems.push("The Tap action is not one scene.apply.");
  else if (!same3([...new Set(lights)].sort(), [...new Set(b.targets)].sort())) problems.push("The Scene and Targets name different lights.");
  if (b.watch.length > 0) problems.push("LED watches is set, so the LED follows those entities, not the Scene.");
  return problems;
}

// src/model/device-health.ts
var LOW_BATTERY = 20;
var UNAVAILABLE = "unavailable";
var NO_VALUE = /* @__PURE__ */ new Set([UNAVAILABLE, "unknown", "none", ""]);
var isEventsEntity = (e) => e.uniqueId.endsWith("_control4_event");
var isProperty = (uniqueId, property) => new RegExp(`^0x[0-9a-f]{16}_${property}(_|$)`, "i").test(uniqueId);
function numberOf(state, min, max) {
  if (state === void 0 || NO_VALUE.has(state.trim().toLowerCase())) return void 0;
  const n = Number(state);
  return Number.isFinite(n) && n >= min && n <= max ? n : void 0;
}
function lastSeenOf(state) {
  if (state === void 0 || NO_VALUE.has(state.trim().toLowerCase())) return void 0;
  const ms = /^\d+(\.\d+)?$/.test(state.trim()) ? Number(state) : Date.parse(state);
  return Number.isFinite(ms) && ms >= Date.UTC(2001, 0, 1) ? new Date(ms).toISOString() : void 0;
}
function deviceHealth(entities2) {
  const own = entities2.filter((e) => e.platform === "mqtt" && !e.disabled && e.state !== void 0 && !isEventsEntity(e));
  const offline = own.length > 0 && own.every((e) => e.state === UNAVAILABLE);
  const stateOf2 = (is) => own.find((e) => e.entityId.startsWith("sensor.") && is(e))?.state;
  const lastSeen = lastSeenOf(stateOf2((e) => isProperty(e.uniqueId, "last_seen")));
  const linkQuality = numberOf(
    stateOf2((e) => isProperty(e.uniqueId, "linkquality")),
    0,
    255
  );
  const battery = numberOf(
    stateOf2((e) => e.deviceClass === "battery"),
    0,
    100
  );
  return {
    offline,
    ...lastSeen !== void 0 ? { lastSeen } : {},
    ...linkQuality !== void 0 ? { linkQuality } : {},
    ...battery !== void 0 ? { battery: Math.round(battery) } : {}
  };
}
var batteryLow = (h) => h.battery !== void 0 && h.battery < LOW_BATTERY;
var OFFLINE = "Offline: Home Assistant has it as unavailable. Check its power or batteries; if every device is offline, check Zigbee2MQTT.";
function healthProblems(h) {
  return [...h.offline ? [OFFLINE] : [], ...batteryLow(h) ? [`Battery low: ${h.battery} %.`] : []];
}
var healthMark = (h) => `${h.offline ? "offline" : "there"} ${h.battery ?? "-"}`;

// src/model/other-automations.ts
var GESTURES = ["tap", "hold", "double", "triple", "quad"];
var BUTTON_NAME = "button_[0-9]+|top|bottom|high|medium_high|medium_low|low|off|outlet_[12]";
var GESTURE_TEXT = {
  tap: gestureText(
    "initial_switch_press|remote_button_(?:fast_)?short_(?:press|release)|remote_button_tap_known",
    "press|release|single|fast_single|tap_known"
  ),
  hold: gestureText("remote_button_long_(?:press|release)", "hold|hold_release"),
  double: gestureText("remote_button_(?:fast_)?double_press", "double|fast_double"),
  triple: gestureText("remote_button_(?:fast_)?triple_press", "triple|fast_triple"),
  quad: gestureText("remote_button_(?:fast_)?quadruple_press", "quadruple|fast_quadruple")
};
function gestureText(commands, suffixes) {
  return new RegExp(`\\b(?:${commands})\\b|\\b(?:${BUTTON_NAME})_(?:${suffixes})\\b`);
}
function blueprintOf(a) {
  const path4 = a.blueprintPath ?? a.config.use_blueprint?.path;
  return typeof path4 === "string" ? /([^/]+)\.yaml$/.exec(path4)?.[1] ?? path4 : null;
}
var readings = /* @__PURE__ */ new WeakMap();
function readingOf(config) {
  let r = readings.get(config);
  if (!r) {
    const names2 = (text2) => new Set([...text2.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)].map((m) => m[0]));
    const body = bodyOf(config);
    const heard = heardText(config);
    r = { body, lower: body.toLowerCase(), heard: heard.toLowerCase(), entities: names2(body), heardEntities: names2(heard) };
    readings.set(config, r);
  }
  return r;
}
var names = (text2, entities2, refs) => text2.includes(refs.id) || !!refs.ieee && text2.includes(refs.ieee) || refs.entities.some((e) => entities2.has(e));
function triggerHears(t, refs) {
  const kind = t.trigger ?? t.platform;
  const text2 = JSON.stringify(t).toLowerCase();
  const told = (text2.includes(refs.id) || !!refs.ieee && text2.includes(refs.ieee)) && !/!=|\b(?:not|or|else)\b/.test(text2);
  const events2 = (e) => e === refs.eventsEntity || typeof e === "string" && e.endsWith("_action") && refs.entities.includes(e);
  if (kind === "mqtt") {
    const topic = String(t.topic ?? "");
    if (refs.ieee && topic.toLowerCase().includes(refs.ieee)) return "own";
    if (topic.includes("control4/event")) return told ? "own" : "shared";
    return topic.endsWith("/action") ? "shared" : null;
  }
  if (kind === "event") return String(t.event_type ?? "").startsWith("control4") ? told ? "own" : "shared" : null;
  if (kind === "state") return asList(t.entity_id).length && asList(t.entity_id).every(events2) ? "own" : asList(t.entity_id).some(events2) ? "shared" : null;
  if (kind === "event.received") {
    const target = t.target ?? {};
    const all = [...asList(target.entity_id), ...asList(target.device_id)];
    const mine = all.filter((x) => x === refs.eventsEntity || x === refs.id);
    const only = mine.length === all.length && Object.keys(target).every((k2) => k2 === "entity_id" || k2 === "device_id");
    return mine.length ? only ? "own" : "shared" : null;
  }
  return kind === "device" && t.device_id === refs.id ? "own" : null;
}
function hearsButtons(config, refs) {
  const hears = triggersOf(config).map((t) => triggerHears(t, refs));
  if (hears.includes("own")) return true;
  if (!hears.includes("shared")) return false;
  const r = readingOf(config);
  return names(r.heard, r.heardEntities, refs);
}
function buttonsIn(text2, count3) {
  const found = /* @__PURE__ */ new Set();
  for (const m of text2.matchAll(/\bbutton_([0-9]+)\b/g)) found.add(Number(m[1]));
  for (const m of text2.matchAll(/(?:\\?"|')(top|bottom|outlet_[12])(?:\\?"|')/g)) found.add(buttonOfEvent(m[1]));
  for (const m of text2.matchAll(new RegExp(`\\b(${BUTTON_NAME})_(?:press|release|single|double|triple|quadruple|hold|fast_[a-z]+|tap_known)\\b`, "g")))
    found.add(buttonOfEvent(m[1]));
  return [...found].filter((n) => n >= 1 && n <= count3).sort((a, b) => a - b);
}
var LED_SETTING = /^(?:select|number)\..*(?:_led_|_led$|backlight)/;
function useOf(a, refs) {
  const { body, lower, entities: entities2 } = readingOf(a.config);
  if (!names(lower, entities2, refs)) return void 0;
  const blueprint = blueprintOf(a);
  let hears = null;
  let leds = null;
  if (blueprint === null) {
    if (hearsButtons(a.config, refs)) hears = { gestures: GESTURES.filter((g) => GESTURE_TEXT[g].test(body)), buttons: buttonsIn(body, refs.buttons) };
    const setsLeds = /\bled_status\b/.test(body) || refs.entities.some((e) => LED_SETTING.test(e) && body.includes(e));
    leds = setsLeds ? "sets" : /\bled_(?:effect|stop)\b/.test(body) ? "flashes" : null;
  } else if (blueprint === "c4_kp_led_notify") {
    leds = "flashes";
  }
  return { id: a.id, entityId: a.entityId, alias: a.alias, enabled: a.enabled, blueprint, hears, leds };
}
function usesOf(refs, others) {
  return others.flatMap((a) => useOf(a, refs) ?? []).sort((x, y) => x.alias.localeCompare(y.alias));
}
function listWords2(words) {
  return words.length <= 1 ? words[0] ?? "" : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
function buttonWords(numbers, labels) {
  const names2 = numbers.map((n) => labels[n - 1] ?? `Button ${n}`);
  if (names2.length > 1 && names2.every((x) => /^Button \d+$/.test(x))) return `Buttons ${listWords2(names2.map((x) => x.slice(7)))}`;
  return listWords2(names2);
}

// src/model/move-shapes.ts
var OTHER = /\b(?:now|utcnow|today_at|as_timestamp|time_since|time_until|relative_time|expand|(?:area|label|floor|device|integration)_\w+)\s*\(|\brandom\b|~/;
var OTHERS = /\{%|\b(?:else|elif|iif|not|reject\w*)\b|!=/;
var DIM = /^brightness_(?:move|step)(?:_onoff|_pct)?$/;
function dims(c) {
  const only = (data) => Object.keys(data).some((k2) => DIM.test(k2)) && Object.keys(data).every((k2) => DIM.test(k2) || k2 === "transition" || k2 === "entity_id");
  if (c.service === "light.turn_on") return only(c.data);
  if (c.service !== "mqtt.publish") return false;
  const payload = c.data.payload;
  if (typeof payload === "object" && payload !== null) return only(payload);
  const text2 = String(payload ?? c.data.payload_template ?? "");
  try {
    return only(Object(JSON.parse(text2)));
  } catch {
    const keys = [...text2.matchAll(/["'](\w+)["']\s*:/g)].map((m) => [m[1], null]);
    return only(Object.fromEntries(keys));
  }
}
var stepsFan = (c) => /^fan\.(?:increase|decrease)_speed$/.test(c.service);
function partsOf(c) {
  const listed2 = (x) => (Array.isArray(x) ? x : [x]).filter((p) => p?.enabled !== false);
  if ("and" in c) return { all: true, parts: listed2(c.and) };
  if ("or" in c) return { all: false, parts: listed2(c.or) };
  if (c.condition === "and") return { all: true, parts: listed2(c.conditions) };
  if (c.condition === "or") return { all: false, parts: listed2(c.conditions) };
  return null;
}
var templateOf = (c) => typeof c === "string" ? c : c?.condition === "template" ? String(c.value_template) : void 0;
function plain(c) {
  if (templateOf(c) !== void 0) return true;
  if (typeof c !== "object" || c === null) return false;
  const group = partsOf(c);
  return group ? group.parts.every(plain) : c.condition === "trigger";
}
function tellsApart(c, refs) {
  let text2 = templateOf(c)?.toLowerCase();
  if (text2 === void 0) {
    const group = typeof c === "object" && c !== null ? partsOf(c) : null;
    return !!group && (group.all ? group.parts.some((p) => tellsApart(p, refs)) : group.parts.every((p) => tellsApart(p, refs)));
  }
  const is = new RegExp(`==\\s*\\\\?['"](?:${refs.id}|${refs.ieee})\\\\?['"]|['"](?:${refs.id}|${refs.ieee})\\\\?['"]\\s*==`);
  if (/\bor\b/.test(text2)) for (let was = ""; was !== text2; ) [was, text2] = [text2, text2.replace(/\([^()]*\)/g, "")];
  return is.test(text2) && !/\bor\b/.test(text2);
}
function holdShape(config, hears, refs, mine) {
  if (hears.gestures.length !== 1 || hears.gestures[0] !== "hold" || !hears.buttons.length) return null;
  const calls = callsOf(config);
  const does = !calls.length ? null : calls.every(dims) ? "dims" : calls.every(stepsFan) ? "fan" : null;
  const body = bodyOf(config);
  if (!does || OTHER.test(body) || OTHERS.test(body)) return null;
  const heard = triggersOf(config).map(
    (t) => triggerHears(t, refs) === "shared" && String(t.topic ?? "").endsWith("/action") ? null : triggerHears(t, refs)
  );
  if (heard.includes(null)) return null;
  const devices = [
    ...heardText(config).toLowerCase().matchAll(/\b(?:0x[0-9a-f]{16}|[0-9a-f]{32})\b/g)
  ].map((m) => m[0]);
  if (devices.some((d) => d !== refs.ieee && d !== refs.id)) return null;
  const when = calls.flatMap((c) => c.when);
  if (!when.every((c) => c !== OTHERWISE && plain(c))) return null;
  if (heard.includes("shared") && !calls.every((c) => c.when.some((w) => tellsApart(w, refs)))) return null;
  const worked = new Set(calls.flatMap((c) => entitiesOf(c.entities, config, []) ?? []));
  if (!entitiesNamed(config).every((e) => mine.has(e) || worked.has(e))) return null;
  const at = (c) => c.when.reduce(
    (left, w) => {
      const named = buttonsIn(JSON.stringify(w), refs.buttons);
      const both = left.filter((n) => named.includes(n));
      return both.length ? both : left;
    },
    [...hears.buttons]
  );
  return { does, calls: calls.map((call) => ({ call, buttons: at(call) })) };
}
function worksOn(c, config, topicLights2) {
  if (c.service !== "mqtt.publish") return { on: c.wider || !c.entities.length ? void 0 : entitiesOf(c.entities, config, []), picks: false };
  const topic = String(c.data.topic ?? "");
  if (!topic.includes("{{")) return { on: topicLights2(topic), picks: false };
  if (/['"(]/.test(topic) || !variableTexts(config).length) return { on: void 0, picks: true };
  return { on: variableTexts(config).flatMap((t) => topicLights2(t.includes("/") ? t : `/${t}`)), picks: true };
}
function onlyOff(c) {
  const template = templateOf(c);
  if (template !== void 0)
    return /^\s*\{\{-?\s*(?:is_state\([^()]*,\s*['"]off['"]\s*\)|trigger\.to_state\.state\s*==\s*['"]off['"]|\w+\s*\|\s*(?:count|length)\s*>\s*0)\s*-?\}\}\s*$/.test(
      template
    );
  const s = c;
  return typeof s === "object" && s?.condition === "state" && s.state === "off" && s.for === void 0 && s.attribute === void 0;
}
function fullyOn(c) {
  const { entity_id: _entity, transition: _transition, ...rest } = c.data;
  return Object.entries(rest).every(([k2, v]) => k2 === "brightness_pct" && Number(v) === 100 || k2 === "brightness" && Number(v) === 255);
}
var waits = (config) => /"(?:wait_for_trigger|wait_template|while|until|count)":/.test(JSON.stringify(config.actions ?? config.action ?? []));
var SOON = 60;
function keepsOn(config, mine, watched) {
  const calls = callsOf(config);
  const on = calls.filter(
    (c) => /^(?:light|switch|fan|homeassistant|.*\{\{.*)\.turn_on$/.test(c.service) || c.service === "device" && /"type":"turn_on"/.test(c.text)
  );
  const targets = on.map((c) => c.wider || !c.entities.length ? void 0 : entitiesOf(c.entities, config, watched));
  if (!targets.some((t) => t?.some((e) => mine.includes(e)))) return targets.includes(void 0) ? "unclear" : null;
  const only = calls.length === on.length && targets.every((t) => t?.every((e) => watched.includes(e))) && calls.every((c) => fullyOn(c) && c.when.every(onlyOff)) && (longestWait(config) ?? Number.POSITIVE_INFINITY) <= SOON && !OTHER.test(bodyOf(config)) && !waits(config) && triggersOf(config).every((t) => t.from === void 0 || t.from === "on") && entitiesNamed(config).every((e) => watched.includes(e));
  return only ? "only" : "more";
}
function setsNumber(config, number2) {
  const names2 = (text2) => new RegExp(`(?<![\\w.])${number2.replace(".", "\\.")}(?!\\w)`).test(text2);
  const sets = callsOf(config).filter((c) => c.service === "number.set_value");
  const targets = JSON.stringify(sets.map((c) => c.entities));
  if (names2(targets)) return true;
  if (!targets.includes("{{")) return false;
  const { triggers: _triggers, trigger: _trigger, ...rest } = config;
  return names2(bodyOf(rest));
}

// src/model/device-move.ts
function watchedOff(config) {
  return triggersOf(config).flatMap((t) => {
    if ((t.trigger ?? t.platform) !== "state" || !asList(t.to).includes("off")) return [];
    return asList(t.entity_id).filter((e) => typeof e === "string");
  });
}
var THEN = "then take that out of it, or turn it off if that is all it does";
function planDeviceMove(o) {
  const configs = new Map(o.others.map((a) => [a.entityId, a.config]));
  const move = { buttons: [], settings: {}, moved: [], replaces: [], left: [] };
  const replace = (u) => move.replaces.push({ id: u.id, entityId: u.entityId, alias: u.alias });
  for (const u of o.uses) {
    const config = configs.get(u.entityId);
    if (!config || u.blueprint !== null || !u.enabled) continue;
    const leave = (what) => move.left.push({ automation: u.alias, what });
    const shared = u.hears ? o.alsoHeard(u.entityId) : [];
    if (shared.length) {
      leave(`also works ${listWords2([...shared])}: set this up on each of them here, then turn it off`);
      continue;
    }
    const buttons = u.hears?.buttons ?? [];
    const targets = (n) => holdTargets(o.config, n);
    const hold = u.hears && holdShape(config, u.hears, o.refs, /* @__PURE__ */ new Set([...o.refs.entities, ...buttons.flatMap(targets)]));
    if (hold) {
      const fan = hold.does === "fan";
      if (fan && !o.has("fan_hold_tick")) {
        leave("steps a fan's speed while held, which c4_device's hold can't do yet");
        continue;
      }
      const works = hold.calls.map(({ call, buttons: at }) => ({ at, ...worksOn(call, config, o.topicLights) }));
      const isTheirs = (w, e) => w.picks ? w.at.some((n) => targets(n).includes(e)) : w.at.every((n) => targets(n).includes(e));
      if (works.some((w) => w.on === void 0)) {
        leave(`${fan ? "steps a fan's speed" : "dims lights"} on a hold, which can't be read here: set the button's Targets and hold here, ${THEN}`);
        continue;
      }
      const elsewhere = [...new Set(works.flatMap((w) => (w.on ?? []).filter((e) => !isTheirs(w, e))))];
      if (!fan && elsewhere.length) {
        leave(
          `dims ${listWords2(elsewhere)} on a hold of a button whose Targets here don't include ${elsewhere.length === 1 ? "it" : "them"}: make that the same first`
        );
        continue;
      }
      const drives = buttons.filter((n) => o.paddle[n - 1] === true);
      if (drives.length) {
        leave(
          `holds ${buttonWords(drives, o.labels)}, ${drives.length === 1 ? "which drives" : "which drive"} its own load: a hold does nothing else here`
        );
        continue;
      }
      const ok = buttons.filter(
        (n) => holdWorks(o.config, n) === (fan ? "fan" : "lights") && !works.some((w) => !w.picks && w.at.includes(n) && w.on?.some((e) => !targets(n).includes(e)))
      );
      const without = buttons.filter((n) => !ok.includes(n));
      const smooth = !fan && /\bbrightness_move(?:_onoff)?\b/.test(bodyOf(config)) && o.has("b1_hold_style");
      const pending = ok.filter((n) => !(o.config.buttons[n - 1].hold && (!smooth || o.config.buttons[n - 1].holdStyle === "smooth")));
      const one2 = without.length === 1;
      if (without.length && fan)
        leave(
          `steps a fan's speed while ${buttonWords(without, o.labels)} ${one2 ? "is" : "are"} held: make that fan ${one2 ? "its" : "their"} Targets, with no light, first`
        );
      else if (without.length)
        leave(
          `holds ${buttonWords(without, o.labels)}, which ${one2 ? "has" : "have"} no lights here to dim: give ${one2 ? "it" : "them"} Targets first`
        );
      else {
        for (const n of pending) move.buttons.push({ n, ...smooth ? { holdStyle: "smooth" } : {} });
        const on = `${fan ? "Hold steps the fan's speed" : "Hold to dim"} on ${buttonWords(ok, o.labels)}`;
        move.moved.push({ automation: u.alias, what: pending.length ? `${on}${smooth ? ", Smooth" : ""}` : `${on}, set up here already` });
        replace(u);
      }
      continue;
    }
    if (o.has("night_dim_when") && o.refs.entities.some((e) => /^number\..*_default_on_brightness$/.test(e) && setsNumber(config, e)))
      leave(`sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), ${THEN}`);
    if (u.leds === "sets") leave(`sets its LEDs: set its LED look here (what each button's LED watches, its colours and night look), ${THEN}`);
    if (u.leds === "flashes") leave(`flashes its LEDs for an alert: make it an LED alert here, ${THEN}`);
    if (u.hears) leave(`runs on ${u.hears.gestures.length ? listWords2(u.hears.gestures) : "any press"}: set that up on its button here, ${THEN}`);
  }
  for (const a of o.others) {
    if (blueprintOf(a) !== null || !a.enabled) continue;
    const watched = watchedOff(a.config);
    const mine = watched.filter((e) => o.ownLoads.includes(e));
    const keeps = mine.length && o.keepsLoad ? keepsOn(a.config, mine, watched) : null;
    if (!keeps) continue;
    const already = o.config.settings.keep_load_on === true;
    if (keeps !== "only") {
      if (already || !o.has("keep_load_on")) continue;
      move.left.push({
        automation: a.alias,
        what: keeps === "more" ? `turns this device's load back on, and does more or only sometimes: turn Keep its own load on on here, ${THEN}` : `turns something on when this device's load goes off, which can't be read here: if it is that load, turn Keep its own load on on here, ${THEN}`
      });
      continue;
    }
    if (!o.has("keep_load_on")) {
      move.left.push({ automation: a.alias, what: "keeps this device's load on, which needs a newer c4_device blueprint" });
      continue;
    }
    if (!o.paddle.length || !o.paddle.every((x) => x === false)) {
      move.left.push({
        automation: a.alias,
        what: "keeps the load on, which Keep its own load on does only while the paddle doesn't drive it: set that first (Paddle controls local load off, or both halves event_only)"
      });
      continue;
    }
    if (!already) move.settings.keep_load_on = true;
    const rest = watched.filter((e) => !o.ownLoads.includes(e) && !o.keptOn.has(e));
    if (already && rest.length) continue;
    move.moved.push({
      automation: a.alias,
      what: rest.length ? `Keep its own load on (it also keeps ${rest.length} other load${rest.length === 1 ? "" : "s"} on, so it stays on until those devices have moved too)` : already ? "Keep its own load on is set up here already" : "Keep its own load on"
    });
    if (!rest.length) move.replaces.push({ id: a.id, entityId: a.entityId, alias: a.alias });
  }
  if (!o.runs && (move.moved.length || move.replaces.length)) {
    const left = move.moved.map((m) => ({ ...m, what: `${m.what}: moves once this device's automation is on` }));
    return { buttons: [], settings: {}, moved: [], replaces: [], left: [...left, ...move.left] };
  }
  if (!move.buttons.length && !Object.keys(move.settings).length && !move.replaces.length && !move.left.length) return null;
  return move;
}

// src/model/led-preview.ts
var ON_STATES = /* @__PURE__ */ new Set([
  "on",
  "open",
  "opening",
  "closing",
  "unlocked",
  "unlocking",
  "playing",
  "buffering",
  "home",
  "heat",
  "cool",
  "heat_cool",
  "auto",
  "dry",
  "fan_only",
  "armed_home",
  "armed_away",
  "armed_night",
  "armed_vacation",
  "armed_custom_bypass",
  "triggered",
  "pending",
  "arming",
  "cleaning",
  "active"
]);
var GONE = /* @__PURE__ */ new Set(["unavailable", "unknown"]);
var SAME_AS_DAY = "(same as day)";
var TREAT_AS_OFF = "Treat as off";
var isRecord6 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var isNumber = (text2) => /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(text2);
var float = (v, fallback = 0) => {
  const n = typeof v === "number" ? v : typeof v === "string" && isNumber(v) ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
};
var int = (v, fallback = 0) => Math.trunc(float(v, fallback));
var stateOf = (states, entity) => states[entity]?.state ?? "unknown";
var isOn2 = (states, entity) => states[entity]?.state === "on";
function roomAll(config) {
  return [.../* @__PURE__ */ new Set([...config.buttons.flatMap((b) => b.targets), ...config.roomExtra])];
}
function watchedBy(b, config) {
  if (b.watch.length) return b.watch;
  return b.mode === "room_off" || b.mode === "room_master" ? roomAll(config) : b.targets;
}
function sceneNow(b, states) {
  const action = writeAction(b.tap);
  const step = Array.isArray(action) && action.length === 1 && isRecord6(action[0]) ? action[0] : {};
  const data = isRecord6(step.data) ? step.data : {};
  const lights = ("action" in step ? step.action : step.service) === "scene.apply" && isRecord6(data.entities) ? data.entities : {};
  const named = Object.keys(lights).sort();
  let wrong = named.length === 0 || JSON.stringify(named) !== JSON.stringify([...new Set(b.targets)].sort());
  let active = true;
  for (const [entity, spec] of Object.entries(lights)) {
    const light = isRecord6(spec) ? spec : { state: spec };
    const state = light.state === true ? "on" : light.state === false ? "off" : light.state;
    if (state === null || state === void 0) wrong = true;
    const level = light.brightness != null ? light.brightness : light.brightness_pct != null ? float(light.brightness_pct) * 2.55 : null;
    const now = states[entity]?.attributes?.brightness ?? null;
    const offLevel = level !== null && state === "on" && entity.startsWith("light.") && (now === null || Math.abs(float(now) - float(level)) > 5.1);
    if (stateOf(states, entity) !== String(state) || offLevel) active = false;
  }
  return { wrong, active: active && !wrong };
}
function nightLook(config, states, night) {
  const s = config.settings;
  if (!night || s.night_enabled !== true) return false;
  if (s.night_needs_dark === false) return true;
  const lights = Array.isArray(s.room_lights) && s.room_lights.length ? s.room_lights.map(String) : roomAll(config);
  return !lights.some((e) => isOn2(states, e));
}
function nightFollows(config, states) {
  const entity = config.settings.night_entity;
  return typeof entity === "string" && entity !== "" ? isOn2(states, entity) : void 0;
}
function ledLook(b, config, states, night) {
  const watched = watchedBy(b, config);
  const scene = b.mode === "scene" && b.watch.length === 0;
  if (watched.length === 0 && !scene) return null;
  const s = config.settings;
  const now = watched.map((e) => stateOf(states, e));
  let fault = now.some((st) => GONE.has(st));
  let on;
  if (scene) {
    const sc = sceneNow(b, states);
    fault ||= sc.wrong;
    on = sc.active;
  } else {
    const lit = now.filter((st) => ON_STATES.has(st) || isNumber(st) && Number(st) > 0).length;
    on = (s.led_match ?? "any") === "any" ? lit > 0 : lit === now.length;
  }
  const nightColour = on ? b.nightOn : b.nightOff;
  if (nightLook(config, states, night) && nightColour !== SAME_AS_DAY) return { on, colour: nightColour, brightness: int(s.night_brightness ?? 10) };
  const onBrightness = int(s.led_on_brightness ?? 75);
  const faultColour = String(s.fault_colour ?? "Red");
  if (fault && faultColour !== TREAT_AS_OFF) return { on, colour: faultColour, brightness: onBrightness, fault: true };
  if (!on) return { on, colour: b.off, brightness: int(s.led_off_brightness ?? 15) };
  if (s.led_follow !== true) return { on, colour: b.on, brightness: onBrightness };
  const levels = watched.filter((e) => isOn2(states, e)).map((e) => {
    const v = states[e]?.attributes?.brightness;
    return v === null || v === void 0 ? 100 : Math.round(float(v, 255) / 2.55);
  });
  return { on, colour: b.on, brightness: Math.max(levels.length ? Math.max(...levels) : 100, 5) };
}

// src/model/live-state.ts
var ON_STATES2 = /* @__PURE__ */ new Set(["on", "open", "playing", "home", "heat", "cool", "heat_cool", "auto"]);
var GONE2 = /* @__PURE__ */ new Set(["unavailable", "unknown"]);
var isOn3 = (entity, state) => entity.startsWith("media_player.") ? state !== "off" : ON_STATES2.has(state);
function loadsOf(b, config, own = []) {
  if (b.mode === "room_off" || b.mode === "room_master") return [.../* @__PURE__ */ new Set([...config.buttons.flatMap((x) => x.targets), ...config.roomExtra])];
  if (b.mode === "scene" && b.tap.kind === "scene") return [.../* @__PURE__ */ new Set([...b.tap.lights.map((l) => l.entity), ...own])];
  return [.../* @__PURE__ */ new Set([...b.targets, ...own])];
}
function percent(s) {
  const b = s?.attributes?.brightness;
  return typeof b === "number" && Number.isFinite(b) ? Math.max(1, Math.round(b / 2.55)) : void 0;
}
function partOf(entity, states, nameOf) {
  const s = states[entity];
  const gone = s === void 0 || GONE2.has(s.state);
  const on = !gone && isOn3(entity, s.state);
  const level = on ? percent(s) : void 0;
  const text2 = gone ? "Unavailable" : on ? level !== void 0 ? `On \xB7 ${level}%` : "On" : "Off";
  return { name: nameOf(entity), on, text: text2, gone, ...level !== void 0 ? { level } : {} };
}
function loadState(loads, states, nameOf = (e) => e) {
  if (loads.length === 0) return null;
  const all = loads.map((e) => partOf(e, states, nameOf));
  const on = all.filter((p) => p.on).length;
  const unavailable = all.filter((p) => p.gone).length;
  const total = loads.length;
  const level = total === 1 ? all[0].level : void 0;
  let text2;
  if (unavailable === total) text2 = "Unavailable";
  else if (total === 1) text2 = all[0].text;
  else if (on === 0) text2 = "All off";
  else if (on === total) text2 = "All on";
  else text2 = `${on} of ${total} on`;
  const parts = all.map(({ name, on: lit, text: t }) => ({ name, on: lit, text: t }));
  return { on, total, unavailable, ...level !== void 0 ? { level } : {}, text: text2, parts };
}
function buttonLoad(b, config, states, own = [], nameOf) {
  return loadState(loadsOf(b, config, own), states, nameOf);
}
var MODE_VERB = {
  toggle: "Toggles",
  on: "Turns on",
  off: "Turns off",
  brighten: "Brightens",
  dim: "Dims"
};
function namesText(names2) {
  if (names2.length <= 1) return names2[0] ?? "";
  if (names2.length === 2) return `${names2[0]} and ${names2[1]}`;
  return `${names2[0]} + ${names2.length - 1} more`;
}
var blank = (b) => b.targets.length === 0 && b.watch.length === 0 && b.led.length === 0 && [b.tap, b.double, b.triple, b.quad].every((a) => a.kind === "none") && (b.roomNight ?? "none") === "none";
function tapText(b, nameOf, kind, own = []) {
  if (b.mode === "room_off") return "Turns the room off";
  if (b.mode === "room_master") return "Room master: off, or all on";
  if (b.mode === "scene") {
    const n = b.tap.kind === "scene" ? b.tap.lights.length : 0;
    return n ? `Scene: ${n} light${n === 1 ? "" : "s"}` : "Scene, with no lights yet";
  }
  if (b.tap.kind !== "none") return own.length ? "Its own load, and its own tap action" : "Runs its own tap action";
  if (b.targets.length === 0 && own.length) return `Its own load: ${namesText(own.map(nameOf))}`;
  if (b.targets.length === 0) return kind === "paddle" ? "Its own load only (no Targets)" : blank(b) ? "Not set up" : "No Targets";
  const verb = `${MODE_VERB[b.mode] ?? "Controls"} ${namesText(b.targets.map(nameOf))}`;
  return own.length ? `${verb}, and its own load` : verb;
}
function usesOwnLoad(config) {
  return config.roomExtra.length === 0 && config.buttons.every((b) => loadsOf(b, config).length === 0);
}
function deviceLoad(config, states, nameOf, own = []) {
  const loads = [
    ...new Set(config.buttons.flatMap((b, i) => b.mode === "room_off" || b.mode === "room_master" ? own[i] ?? [] : loadsOf(b, config, own[i])))
  ];
  const s = loadState(loads, states, nameOf);
  return s && loads.length === 1 ? { ...s, name: nameOf(loads[0]) } : s;
}

// src/model/preview.ts
var MODE_WORD = { room_off: "Room off", room_master: "Room", scene: "Scene" };
function engravable(profile) {
  return profile.kind === "keypad" || profile.kind === "fan";
}
function captionOf(profile, b, label, nameOf, engraving) {
  if (engraving && engravable(profile)) return engraving;
  if (profile.kind !== "keypad") return label;
  if (MODE_WORD[b.mode]) return MODE_WORD[b.mode];
  if (b.targets.length) return nameOf(b.targets[0]);
  return b.tap.kind === "none" ? "" : "Action";
}
function withAlert(buttons, shown) {
  if (!shown || shown.buttons === null) return buttons;
  const on = shown.buttons === "all" ? buttons.map((b) => b.number) : shown.buttons.filter((n) => buttons.some((b) => b.number === n));
  return buttons.map((b) => {
    const index = on.indexOf(b.number);
    if (index < 0) return b;
    const alert = { name: shown.name, effect: shown.effect, speed: shown.speed, index, of: on.length };
    return { ...b, led: { colour: shown.colour, brightness: shown.brightness, alert } };
  });
}
function drawnButtons(o) {
  const own = o.own;
  const drivesOwn = (i) => o.paddle?.[i] === true || (o.paddle?.[i] ?? null) === null && usesOwnLoad(o.config);
  const buttons = o.labels.map((label, i) => {
    const b = o.config.buttons[i];
    const engraving = engravable(o.profile) ? o.engravings?.[String(i + 1)] : void 0;
    return {
      number: i + 1,
      label,
      caption: captionOf(o.profile, b, label, o.nameOf, engraving),
      ...engraving ? { engraved: true } : {},
      led: o.profile.leds ? ledOf(b, o) : null,
      problem: sceneProblems(b).length > 0,
      does: tapText(b, o.nameOf, drivesOwn(i) ? o.profile.kind : void 0, own?.[i]),
      load: buttonLoad(b, o.config, o.states, own?.[i], o.nameOf)
    };
  });
  return o.profile.leds ? withAlert(buttons, o.alert) : buttons;
}
function ledOf(b, o) {
  const look = ledLook(b, o.config, o.states, o.night);
  return look && { colour: look.colour, brightness: look.brightness, ...look.fault ? { fault: true } : {} };
}
function backlightOf(model, config, states, night) {
  if (!HAS_KEYCAPS.has(model)) return null;
  const s = config.settings;
  return Number(s.night_backlight === true && nightLook(config, states, night) ? s.night_backlight_level : s.day_backlight_level);
}

// src/model/device-settings.ts
var SETTING_GROUPS = [
  { key: "paddle", name: "Paddle and load" },
  { key: "dimming", name: "Dimming" },
  { key: "leds", name: "LEDs" },
  { key: "timing", name: "Timing" },
  { key: "other", name: "Other" }
];
var GROUP_RULES = [
  ["paddle", /local_control|button_behaviou?r|button_position_\d+_behaviou?r/],
  ["leds", /(^|_)(led|backlight)(_|$)|^button_\d+_(idle|pressed)_colou?r$/],
  ["timing", /multi_?click|multi_?tap|_tap_|click_time|press_time/],
  ["dimming", /brightness|transition|ramp|fade|cold_start|level/]
];
function settingGroupOf(key) {
  return GROUP_RULES.find(([, re]) => re.test(key))?.[0] ?? "other";
}
var ORDER = {
  paddle: [/local_control/, /^top_/, /^bottom_/, /button_position/],
  dimming: [
    /default_on/,
    /min_brightness/,
    /max_brightness/,
    /^on_transition/,
    /^off_transition/,
    /ramp_up/,
    /ramp_down/,
    /cold_start_level/,
    /cold_start_time/
  ],
  // the LEDs' shared settings first; then each LED, top before bottom, 1 before 2
  leds: [/^led_brightness/, /^led_transition/, /^backlight_colou?r/, /^backlight_brightness/],
  timing: [],
  other: []
};
function ledSlot(key) {
  const m = /^(?:led|button)_(top|bottom|\d+)_(.+)$/.exec(key);
  if (!m) return void 0;
  const slot = m[1] === "top" ? 0 : m[1] === "bottom" ? 1 : Number(m[1]) + 1;
  const parts = [/mode/, /on_colou?r|idle_colou?r/, /off_colou?r|pressed_colou?r/];
  const part = parts.findIndex((re) => re.test(m[2]));
  return [slot, part === -1 ? parts.length : part];
}
function sortSettings(list3) {
  const groupIndex = (s) => SETTING_GROUPS.findIndex((g) => g.key === s.group);
  const rank = (s) => {
    const order = ORDER[s.group];
    const i = order.findIndex((re) => re.test(s.key));
    return i === -1 ? order.length : i;
  };
  const slot = (s) => ledSlot(s.key) ?? [-1, -1];
  return [...list3].sort(
    (a, b) => groupIndex(a) - groupIndex(b) || rank(a) - rank(b) || slot(a)[0] - slot(b)[0] || slot(a)[1] - slot(b)[1] || a.key.localeCompare(b.key, "en", { numeric: true })
  );
}
var WRITTEN_BY_C4_DEVICE = [
  {
    key: /(^|_)backlight_brightness$/,
    writes: (s) => s.night_backlight === true,
    note: "Its automation sets the backlight by day and at night (Dim the backlight at night, in Automation settings)."
  },
  {
    key: /(^|_)default_on_brightness$/,
    writes: (s) => typeof s.night_dim_when === "string" && s.night_dim_when !== "",
    note: "Its automation sets it from Night dim while the paddle switches its load: the night level at night, the Day level (or 100 %) by day (Night dim, in Automation settings)."
  }
];
function writtenBy(key, settings) {
  return WRITTEN_BY_C4_DEVICE.find((w) => w.key.test(key) && w.writes(settings))?.note;
}
function settingService(entity, value) {
  const domain = entity.split(".")[0];
  if (domain === "switch" && typeof value === "boolean") return { domain, service: value ? "turn_on" : "turn_off", data: {} };
  if (domain === "select" && typeof value === "string") return { domain, service: "select_option", data: { option: value } };
  if (domain === "number" && typeof value === "number") return { domain, service: "set_value", data: { value } };
  return void 0;
}
function isSetTo(kind, value, state) {
  if (state === null || state === void 0) return false;
  if (kind === "switch") return state === (value ? "on" : "off");
  if (kind === "number") return Number(state) === value;
  return state === value;
}

// src/server/device-settings.ts
var SETTABLE = /^(switch|select|number)\./;
function settingKey(e, kind) {
  const m = /^0x[0-9a-f]{16}_(.+?)(?:_zigbee2mqtt)?$/i.exec(e.unique_id);
  const key = m ? m[1] : e.entity_id.slice(e.entity_id.indexOf(".") + 1);
  return kind === "switch" ? key.replace(/^switch_/, "") : key;
}
function settingName(e, friendly, device, key) {
  if (e.name) return e.name;
  if (e.original_name) return e.original_name;
  if (typeof friendly === "string" && friendly) {
    const rest = friendly.startsWith(`${device} `) ? friendly.slice(device.length + 1) : friendly;
    return rest[0].toUpperCase() + rest.slice(1);
  }
  const words = key.replace(/_/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}
var finiteNumber = (x) => typeof x === "number" && Number.isFinite(x) ? x : void 0;
function deviceSettings(snap, deviceId, deviceName, automation) {
  const out = [];
  for (const e of snap.entities) {
    if (e.device_id !== deviceId || e.disabled_by || e.entity_category !== "config" || !SETTABLE.test(e.entity_id)) continue;
    const kind = e.entity_id.split(".")[0];
    const s = snap.states[e.entity_id];
    if (!s) continue;
    const a = s.attributes ?? {};
    const key = settingKey(e, kind);
    const setBy = automation ? writtenBy(key, automation) : void 0;
    out.push({
      entity: e.entity_id,
      key,
      kind,
      name: settingName(e, a.friendly_name, deviceName, key),
      group: settingGroupOf(key),
      state: s.state === "unavailable" || s.state === "unknown" ? null : s.state,
      ...kind === "number" ? {
        min: finiteNumber(a.min),
        max: finiteNumber(a.max),
        step: finiteNumber(a.step),
        ...typeof a.unit_of_measurement === "string" ? { unit: a.unit_of_measurement } : {}
      } : {},
      ...kind === "select" ? { options: Array.isArray(a.options) ? a.options.map(String) : [] } : {},
      ...setBy ? { setBy } : {}
    });
  }
  return sortSettings(out);
}

// src/server/health.ts
var healthEntity = (e, s) => ({
  entityId: e.entity_id,
  uniqueId: e.unique_id,
  platform: e.platform,
  disabled: !!e.disabled_by,
  ...s ? { state: s.state } : {},
  ...typeof s?.attributes?.device_class === "string" ? { deviceClass: s.attributes.device_class } : {}
});
function healthOf(snap, deviceId) {
  return deviceHealth(snap.entities.filter((e) => e.device_id === deviceId).map((e) => healthEntity(e, snap.states[e.entity_id])));
}
function healthMarks(snap) {
  const mine = new Map(snap.devices.filter((d) => profileOf(d.model_id) || remoteProfileOf(d.model_id)).map((d) => [d.id, []]));
  for (const e of snap.entities) if (e.device_id) mine.get(e.device_id)?.push(healthEntity(e, snap.states[e.entity_id]));
  return [...mine].map(([id, entities2]) => `${id} ${healthMark(deviceHealth(entities2))}`).join("\n");
}
function mayChangeHealth(before, next) {
  if (before?.state === next?.state) return false;
  return before?.state === "unavailable" || next?.state === "unavailable" || (next ?? before)?.attributes?.device_class === "battery";
}

// src/server/inventory.ts
var LOCAL_CONTROL = /_(switch_)?paddle_local_control(_zigbee2mqtt)?$/;
var behaviourOf = (half) => new RegExp(`_${half}_button_behaviou?r(_zigbee2mqtt)?$`);
var positionBehaviourOf = (position = "[1-7]") => new RegExp(`_button_position_${position}_behaviou?r(_zigbee2mqtt)?$`);
var POSITIONS = [1, 2, 3, 4, 5, 6, 7];
var OWN_LOAD = /^(light|switch|fan)\./;
var isOwnLoad = (e) => !e.disabled_by && !e.entity_category && OWN_LOAD.test(e.entity_id);
function ownLoads(snap, deviceId) {
  return snap.entities.filter((e) => e.device_id === deviceId && isOwnLoad(e)).map((e) => e.entity_id).sort();
}
function control4OwnLoads(snap) {
  const c4 = new Set(snap.devices.filter((d) => profileOf(d.model_id)).map((d) => d.id));
  const settings = snap.entities.filter(
    (e) => e.device_id && c4.has(e.device_id) && [LOCAL_CONTROL, behaviourOf("top"), behaviourOf("bottom"), positionBehaviourOf()].some((re) => re.test(e.unique_id))
  );
  return /* @__PURE__ */ new Set([...[...c4].flatMap((id) => ownLoads(snap, id)), ...settings.map((e) => e.entity_id)]);
}
function ownLoadsByButton(profile, labels, own) {
  if (profile.kind === "keypad" && !POSITIONS_HAVE_BEHAVIOUR.has(profile.model) || own.length === 0) return labels.map(() => []);
  if (profile.kind === "outlet" && own.length === labels.length) return own.map((e) => [e]);
  return labels.map(() => own);
}
function paddleDrives(snap, deviceId, model, buttons) {
  const mine = snap.entities.filter((e) => e.device_id === deviceId && !e.disabled_by);
  const stateOf2 = (re) => {
    const e = mine.find((x) => re.test(x.unique_id) || re.test(x.entity_id));
    if (!e) return void 0;
    const s = snap.states[e.entity_id]?.state;
    return s === void 0 || s === "unavailable" || s === "unknown" ? null : s;
  };
  const per = (fn) => Array.from({ length: buttons }, (_, i) => fn(i));
  if (HALVES_HAVE_BEHAVIOUR.has(model)) {
    const halves = ["top", "bottom"].map((h) => stateOf2(behaviourOf(h)));
    return per((i) => {
      if (i > 1) return null;
      const s = halves[i];
      return s === void 0 ? true : s === null ? null : s !== "event_only";
    });
  }
  if (POSITIONS_HAVE_BEHAVIOUR.has(model)) {
    const device = snap.devices.find((d) => d.id === deviceId);
    const keycaps = keycapsOf(snap, device ? ieeeOf(device) : null);
    const set = parsePositions(keycaps.layout);
    const numbering = !set && keycaps.numbering === "fitted" ? "slots" : keycaps.numbering;
    const behaviour = POSITIONS.map((p) => stateOf2(positionBehaviourOf(p)));
    const fitted = set ?? POSITIONS.filter((p) => behaviour[p - 1] !== void 0);
    return per((i) => {
      const at = fitted.filter((p) => buttonAt(p, fitted, numbering) === i + 1);
      if (!at.length) return fitted.length ? false : null;
      const all = at.map((p) => behaviour[p - 1]).map((s) => s === void 0 ? true : s === null ? null : s !== "event_only");
      return all.every((x) => x === all[0]) ? all[0] : null;
    });
  }
  if (model === "C4-DIM1-Z") {
    const local = stateOf2(LOCAL_CONTROL);
    return per(() => local === void 0 || local === null ? null : local === "on");
  }
  return per(() => null);
}
function resolvedOwn(byButton, drives, config) {
  const fallback = usesOwnLoad(config);
  return byButton.map((own, i) => drives[i] === true ? own : drives[i] === false ? [] : fallback ? own : []);
}
function sharedWith(snap, catalogue2, me, mine) {
  if (mine.size === 0) return [];
  return listDevices(snap).flatMap((d) => {
    if (d.id === me.id || !d.automation) return [];
    const inputs = snap.automations.find((a) => a.id === d.automation?.id)?.inputs;
    if (!inputs) return [];
    const theirs = readConfig(inputs, catalogue2).buttons.flatMap((b) => [
      ...b.targets,
      ...b.tap.kind === "scene" ? b.tap.lights.map((l) => l.entity) : []
    ]);
    return theirs.some((e) => mine.has(e)) ? [{ id: d.id, name: d.name }] : [];
  });
}
var REMOTE_BLUEPRINTS = ["c4_remote", ...OLDER_REMOTE_BLUEPRINTS];
function remoteBlueprintOf(path4) {
  const m = /(?:^|\/)([a-z0-9_]+)\.yaml$/.exec(path4);
  return m && REMOTE_BLUEPRINTS.includes(m[1]) ? m[1] : void 0;
}
function remoteInputOf(blueprint) {
  return blueprint === "c4_sr260_menu_dispatcher" ? "sr260_device" : "remote";
}
function isC4DevicePath(path4) {
  return /(^|\/)c4_device\.yaml$/.test(path4);
}
var ieeeOf = (d) => d.identifiers.find(([domain, id]) => domain === "mqtt" && /^zigbee2mqtt_0x[0-9a-f]{16}$/i.test(id))?.[1].slice("zigbee2mqtt_".length).toLowerCase() ?? null;
function eventsEntityOf(snap, deviceId, ieee) {
  return snap.entities.find(
    (e) => e.device_id === deviceId && !e.disabled_by && e.entity_id.startsWith("event.") && ieee && e.unique_id === `${ieee}_control4_event`
  )?.entity_id ?? null;
}
var NO_EVENTS = "No Control4 events entity: update the control4-z2m extension, with Zigbee2MQTT's Home Assistant integration on.";
function listDevices(snap) {
  const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
  const out = [];
  for (const d of snap.devices) {
    const profile = profileOf(d.model_id);
    if (!profile) continue;
    const ieee = ieeeOf(d);
    const events2 = eventsEntityOf(snap, d.id, ieee);
    const mine = snap.automations.filter((a2) => a2.inputs.c4_device === d.id);
    const a = mine[0];
    const health = healthOf(snap, d.id);
    const problems = healthProblems(health);
    if (!events2) problems.push(NO_EVENTS);
    if (mine.length > 1) problems.push(`${mine.length} c4_device automations use this device; buttons run each of them.`);
    out.push({
      id: d.id,
      name: d.name_by_user || d.name || profile.model,
      area: d.area_id && areas.get(d.area_id) || null,
      model: profile.model,
      modelName: profile.name,
      ieee,
      automation: a ? { id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled } : null,
      eventsEntity: events2,
      problems,
      health
    });
  }
  const key = (s) => `${s.area ?? "\uFFFF"}\0${s.name}`.toLowerCase();
  return out.sort((x, y) => key(x).localeCompare(key(y)));
}
function namedEntities(inputs) {
  const found = /* @__PURE__ */ new Set();
  const walk = (x) => {
    if (typeof x === "string") for (const m of x.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)) found.add(m[0]);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  walk(inputs);
  return [...found];
}
function setupOf(snap, summary, catalogue2) {
  const profile = profileOf(summary.model);
  const inputs = snap.automations.find((a) => a.id === summary.automation?.id)?.inputs ?? { c4_device: summary.id };
  const config = readConfig(inputs, catalogue2);
  const used = Object.keys(inputs).flatMap((k2) => {
    const m = /^b([1-6])_/.exec(k2);
    return m ? [Number(m[1])] : [];
  });
  const keycaps = HAS_KEYCAPS.has(summary.model) ? keycapsOf(snap, summary.ieee) : void 0;
  const capped = keycaps?.caps ? [...new Set(keycaps.caps.map((c) => c.button))].filter((n) => n >= 1 && n <= 6).sort((a, b) => a - b) : void 0;
  const labels = capped ? Array.from({ length: Math.max(...capped) }, (_, i) => `Button ${i + 1}`) : profile.kind === "keypad" ? keypadButtons(profile, used) : profile.buttons;
  const own = ownLoads(snap, summary.id);
  const drives = paddleDrives(snap, summary.id, summary.model, labels.length);
  return { profile, inputs, config, labels, keycaps, own, drives, ownByButton: resolvedOwn(ownLoadsByButton(profile, labels, own), drives, config) };
}
function keycapsOf(snap, ieee) {
  const entry = ieee ? snap.z2m[ieee] : void 0;
  const raw = entry?.options.button_layout;
  const positions = parsePositions(raw);
  const numbering = numberingOf(entry?.options.button_numbering);
  const caps = positions ? capsOf(positions, numbering) ?? null : null;
  return {
    base: entry?.base ?? null,
    layout: raw === void 0 || raw === null || raw === "" ? null : String(raw),
    numbering,
    caps,
    shared: caps ? sharedNumbers(caps) : [],
    beyond: caps ? [...new Set(caps.map((c) => c.button))].filter((n) => n > 6) : []
  };
}
function devicePreviews(snap, catalogue2, looks2 = {}, alertCatalogue2) {
  const nameOf = (e) => String(snap.states[e]?.attributes?.friendly_name ?? e);
  const out = {};
  const house = houseOf(snap);
  const alerts = alertCatalogue2 ? snap.ledAlerts.map((a) => ({ alias: a.alias, enabled: a.enabled, alert: readAlert(a.inputs, alertCatalogue2) })) : [];
  for (const summary of house.devices) {
    const { profile, config, labels, keycaps, own, drives, ownByButton } = setupOf(snap, summary, catalogue2);
    const look = looks2[summary.id];
    const night = nightFollows(config, snap.states) === true;
    const alert = profile.leds ? shownAlert(
      alerts.filter((a) => a.alert.devices.includes(summary.id)),
      snap.states,
      summary.model
    ) : null;
    out[summary.id] = {
      buttons: drawnButtons({
        profile,
        labels,
        config,
        states: snap.states,
        night,
        nameOf,
        engravings: look?.engravings,
        own: ownByButton,
        paddle: drives,
        alert
      }),
      backlight: backlightOf(summary.model, config, snap.states, night),
      caps: keycaps?.caps ?? null,
      finish: look?.finish ?? null,
      // its own load shows even before it is set up (no automation: no Targets), unless its paddle doesn't drive it
      load: deviceLoad(config, snap.states, nameOf, ownByButton),
      elsewhere: elsewhereOf(snap, house, summary, catalogue2, { config, labels, own, drives }).move !== null,
      alert: alert && shownWords(alert, labels)
    };
  }
  return out;
}
function houseOf(snap) {
  const devices = listDevices(snap);
  const entities2 = new Map(devices.map((d) => [d.id, []]));
  for (const e of snap.entities) if (e.device_id) entities2.get(e.device_id)?.push(e);
  const refs = new Map(
    devices.map((d) => [
      d.id,
      { id: d.id, ieee: d.ieee, eventsEntity: d.eventsEntity, entities: (entities2.get(d.id) ?? []).filter((e) => !isOwnLoad(e)).map((e) => e.entity_id) }
    ])
  );
  const keeps = (d) => KEEPS_OWN_LOAD.has(d.model) && snap.automations.some((a) => a.enabled && a.inputs.c4_device === d.id && a.inputs.keep_load_on === true) && // a KD120 has up to 7 positions, a paddle two halves
  paddleDrives(snap, d.id, d.model, POSITIONS_HAVE_BEHAVIOUR.has(d.model) ? POSITIONS.length : 2).every((x) => x === false);
  const keptOn = new Set(devices.filter(keeps).flatMap((d) => ownLoads(snap, d.id)));
  const lights = /* @__PURE__ */ new Map();
  for (const e of snap.entities)
    if (e.device_id && e.entity_id.startsWith("light.") && !e.disabled_by) lights.set(e.device_id, [...lights.get(e.device_id) ?? [], e.entity_id]);
  const zigbeeLights = /* @__PURE__ */ new Map();
  for (const d of snap.devices) {
    const mine = d.identifiers.some(([domain, id]) => domain === "mqtt" && id.startsWith("zigbee2mqtt_")) ? lights.get(d.id) : void 0;
    for (const name of mine ? [d.name, ieeeOf(d)] : []) if (name && mine) zigbeeLights.set(name.toLowerCase(), mine);
  }
  return { devices, refs, keptOn, zigbeeLights };
}
function topicLights(lights, topic) {
  const parts = topic.toLowerCase().replace(/\/set(?:\/.*)?$/, "").split("/");
  for (const path4 of [parts, parts.slice(0, -1)])
    for (let i = 1; i < path4.length; i++) {
      const found = lights.get(path4.slice(i).join("/"));
      if (found) return found;
    }
  return [];
}
function elsewhereOf(snap, house, summary, catalogue2, s) {
  const named = (id) => ({ ...house.refs.get(id), buttons: s.labels.length });
  const refs = named(summary.id);
  const others = usesOf(refs, snap.others);
  const alsoHeard = (entityId) => {
    const a = snap.others.find((x) => x.entityId === entityId);
    return a ? house.devices.filter((d) => d.id !== summary.id && hearsButtons(a.config, named(d.id))).map((d) => d.name) : [];
  };
  const move = planDeviceMove({
    uses: others,
    others: snap.others,
    config: s.config,
    labels: s.labels,
    ownLoads: s.own,
    paddle: s.drives,
    keptOn: house.keptOn,
    refs,
    runs: summary.automation?.enabled ?? true,
    keepsLoad: KEEPS_OWN_LOAD.has(summary.model),
    topicLights: (topic) => topicLights(house.zigbeeLights, topic),
    alsoHeard,
    has: (key) => catalogue2.inputs.has(key)
  });
  return { others, move };
}
function deviceDetail(snap, id, catalogue2, look = null) {
  const house = houseOf(snap);
  const summary = house.devices.find((d) => d.id === id);
  if (!summary || !profileOf(summary.model)) return void 0;
  const { profile, inputs, config, labels, keycaps, own, drives, ownByButton } = setupOf(snap, summary, catalogue2);
  const buttons = labels.map((label, i) => ({ number: i + 1, label, problems: sceneProblems(config.buttons[i]) }));
  const entities2 = {};
  for (const e of [...namedEntities(inputs), ...own]) {
    const s = snap.states[e];
    if (s) entities2[e] = { name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {} };
  }
  const worked = /* @__PURE__ */ new Set([...config.buttons.flatMap((b) => b.targets), ...own]);
  const { others, move } = elsewhereOf(snap, house, summary, catalogue2, { config, labels, own, drives });
  return {
    ...summary,
    profile,
    buttons,
    config,
    entities: entities2,
    ownLoads: ownByButton,
    paddle: drives,
    sharedWith: sharedWith(snap, catalogue2, summary, worked),
    // what its automation writes is marked only while the automation is on
    settings: deviceSettings(snap, summary.id, summary.name, summary.automation?.enabled ? config.settings : null),
    others,
    move,
    ...keycaps ? { keycaps } : {},
    appearance: look
  };
}

// src/server/unsupported.ts
var GENERIC_MODEL = "C4-Zigbee";
var Z2M_MODELS = new Set(control4_z2m_default.models.map((m) => m.model));
var REPORTED_MODEL = /_reported_model(_zigbee2mqtt)?$/;
var isControl4 = (manufacturer, modelId) => manufacturer === "Control4" || !!modelId && /^(C4|LOZ)-/.test(modelId);
function reportedModelOf(snap, deviceId) {
  for (const e of snap.entities) {
    if (e.device_id !== deviceId || e.disabled_by || !REPORTED_MODEL.test(e.unique_id)) continue;
    const s = snap.states[e.entity_id]?.state;
    if (s && s !== "unknown" && s !== "unavailable") return s;
  }
  return null;
}
function asIeee(id) {
  const hex2 = id.replace(/^0x/i, "").replace(/[:-]/g, "").toLowerCase();
  return /^[0-9a-f]{16}$/.test(hex2) ? `0x${hex2}` : null;
}
function zigbeeIeeeOf(d) {
  const z2m2 = ieeeOf(d);
  if (z2m2) return z2m2;
  for (const [kind, id] of [...d.connections ?? [], ...d.identifiers]) {
    const ieee = kind === "zigbee" || kind === "zha" ? asIeee(id) : null;
    if (ieee) return ieee;
  }
  return null;
}
var INTEGRATIONS = { zha: "ZHA", control4: "the Control4 integration", mqtt: "MQTT" };
function integrationOf(d) {
  const domain = d.identifiers[0]?.[0];
  return domain ? INTEGRATIONS[domain] ?? `the ${domain} integration` : "another integration";
}
function whyElsewhere(integration) {
  return `Home Assistant has it through ${integration}, not Zigbee2MQTT, and Studio sets up the devices control4-z2m runs. If it has moved to Zigbee2MQTT, this entry is left over: delete it in Home Assistant.`;
}
function whyUnsupported(model, reportedModel) {
  if (model === GENERIC_MODEL)
    return reportedModel ? `It checked in as a ${reportedModel}, which this control4-z2m doesn't support yet. Update control4-z2m, or ask for the model to be added.` : "control4-z2m doesn't know its model yet. Press one of its buttons so it checks in, or set its model in Zigbee2MQTT (c4_model).";
  if (Z2M_MODELS.has(model)) return `control4-z2m supports the ${model}, but Studio's blueprints can't set it up yet.`;
  return `Neither control4-z2m nor Studio knows the ${model}.`;
}
function listUnsupported(snap) {
  const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
  const inZ2m = new Set(snap.devices.map(ieeeOf).filter((i) => i !== null));
  const out = [];
  for (const d of snap.devices) {
    if (!isControl4(d.manufacturer, d.model_id || d.model) || profileOf(d.model_id) || remoteProfileOf(d.model_id)) continue;
    const z2m2 = ieeeOf(d) !== null;
    if (!z2m2) {
      const ieee = zigbeeIeeeOf(d);
      if (ieee && inZ2m.has(ieee)) continue;
    }
    const model = d.model_id || d.model || GENERIC_MODEL;
    const reportedModel = z2m2 && model === GENERIC_MODEL ? reportedModelOf(snap, d.id) : null;
    out.push({
      id: d.id,
      name: d.name_by_user || d.name || model,
      area: d.area_id && areas.get(d.area_id) || null,
      model,
      reportedModel,
      why: z2m2 ? whyUnsupported(model, reportedModel) : whyElsewhere(integrationOf(d)),
      testable: z2m2
    });
  }
  const key = (s) => `${s.area ?? "\uFFFF"}\0${s.name}`.toLowerCase();
  return out.sort((x, y) => key(x).localeCompare(key(y)));
}

// src/server/demo.ts
var AREAS = ["Entry", "Kitchen", "Living room", "Hall", "Bedroom 1", "Bedroom 2", "Bath 1", "Bath 2", "Garage", "Office", "Stairs", "Basement"];
var MODEL_NAMES = {
  "C4-DIM1-Z": "Control4 In-wall dimmer",
  "C4-APD120": "Control4 Adaptive phase dimmer",
  "C4-FPD120": "Control4 Forward phase dimmer",
  "C4-SW120277": "Control4 Switch",
  "C4-FS1-Z": "Control4 Fireplace switch",
  "C4-KP2-Z": "Control4 2-button keypad",
  "C4-KP3-Z": "Control4 3-button keypad",
  "C4-KP6-Z": "Control4 6-button keypad",
  "C4-KC120277": "Control4 Configurable keypad",
  "C4-4SF120": "Control4 Fan controller",
  "LOZ-5S1-W": "Control4 Switched outlet",
  "LOZ-5D1-W": "Control4 Dimmable outlet",
  "C4-V-ROSW120": "Control4 Switched receptacle",
  "C4-KD120": "Control4 Keypad dimmer",
  // no real model: one Studio has no profile for, which Test this device tests
  "C4-KX120": "Keypad dimmer (untested)",
  "C4-SR250B": "Control4 47-key remote with LCD",
  "C4-SR260": "Control4 50-key remote with LCD",
  [GENERIC_MODEL]: "Control4 Zigbee device (model not yet known)"
};
var DEMO_SET_UPS = {
  19: { led_follow: true, night_entity: "input_boolean.night_mode", night_dim_when: "input_boolean.night_mode", night_dim_level: 10 },
  23: {
    b1_mode: "scene",
    b1_action: [{ action: "scene.apply", data: { entities: { "light.light_40": { state: "on", brightness_pct: 60 }, "light.reading_lamp": "on" } } }]
  }
};
var KEYPAD_1_KEYCAPS = { button_layout: "1, 2, 3, 4, 5", button_numbering: "fitted" };
var DEMO_UNKNOWN_MODEL = "C4-KX120";
var DEMO_UNKNOWN_NAME = "Keypad by the door";
var DEMO_UNKNOWN_OPTIONS = { button_layout: "1, 4, 5, 6", button_numbering: "slots" };
var DEMO_KD120_OPTIONS = { button_layout: "1, 4, 5, 6", button_numbering: "fitted" };
var LIKE_KEYPAD_1 = {
  "Keypad 36": { b1_targets: ["light.light_1"], b2_targets: ["light.light_2", "light.light_3"], b5_mode: "room_off" },
  "Keypad 37": { b1_targets: ["light.light_6"], b3_targets: ["light.light_4"], b3_on: "Blue" },
  "Keypad 38": null
};
function rand(text2) {
  let h = 2166136261;
  for (const c of text2) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 1e4 / 1e4;
}
var titled = (e) => {
  const [domain, object] = e.split(".");
  return object.replace(/^([a-z]+)_(\d+)$/, (_, w, n) => `${w[0].toUpperCase()}${w.slice(1).replace(/_/g, " ")} ${n}`) || domain;
};
var COLOURS = ["off", "white", "warm_white", "red", "orange", "amber", "yellow", "lime", "green", "teal", "cyan", "blue", "purple", "magenta", "pink"];
var settingRange = (min, max, step, unit) => ({ min, max, step, mode: "auto", unit_of_measurement: unit });
var PCT = settingRange(0, 100, 1, "%");
var DIMMING = [
  ["on_transition", "Turn-on fade", "0.5", settingRange(0, 60, 0.1, "s")],
  ["off_transition", "Turn-off fade", "0.5", settingRange(0, 60, 0.1, "s")],
  ["min_brightness", "Min brightness", "10", PCT],
  ["max_brightness", "Max brightness", "100", PCT],
  ["default_on_brightness", "Default on brightness", "100", PCT],
  ["hold_ramp_up", "Hold ramp up", "5000", settingRange(0, 1e4, 100, "ms")],
  ["hold_ramp_down", "Hold ramp down", "5000", settingRange(0, 1e4, 100, "ms")],
  ["cold_start_level", "Cold start level", "0", PCT],
  ["cold_start_time", "Cold start time", "0", settingRange(0, 1e4, 100, "ms")]
];
var paddleLeds = (modes) => ["Top", "Bottom"].flatMap((half) => {
  const h = half.toLowerCase();
  return [
    [`led_${h}_on_color`, `${half} LED on colour`, "white", { options: COLOURS }],
    [`led_${h}_off_color`, `${half} LED off colour`, "off", { options: COLOURS }],
    ...modes ? [[`led_${h}_mode`, `${half} LED mode`, "follow_load", { options: ["programmed", "follow_load", "push_release"] }]] : []
  ];
});
var ledLevels = (transition) => [
  ["led_brightness", "LED brightness", "15", settingRange(1, 100, 1, "%")],
  ...transition ? [["led_transition", "LED transition", "0", settingRange(0, 10, 0.5, "s")]] : []
];
var MULTICLICK = [417, 1e3, 1667].map((ms, i) => [
  `multiclick_time_${i + 1}`,
  `Multi-click time ${i + 1}`,
  String(ms),
  settingRange(50, 5e3, 10, "ms")
]);
var TX_POWER = ["tx_power", "TX power", "0", settingRange(-8, 2, 1, "dBm")];
var BEHAVIOUR = [
  ["top_button_behaviour", "Top button behaviour", "load_on", { options: ["load_on", "load_off", "toggle", "momentary", "event_only"] }],
  ["bottom_button_behaviour", "Bottom button behaviour", "load_off", { options: ["load_on", "load_off", "toggle", "momentary", "event_only"] }]
];
var PADDLE_LOCAL_CONTROL = ["paddle_local_control", "Paddle controls local load", "on", {}];
var keypadLeds = (n, kc) => Array.from({ length: n }, (_, i) => {
  const k2 = kc ? `led_${i + 1}` : `button_${i + 1}`;
  const label = kc ? `LED ${i + 1}` : `Button ${i + 1}`;
  return [
    [`${k2}_idle_color`, `${label} idle colour`, "off", { options: COLOURS }],
    [`${k2}_pressed_color`, `${label} pressed colour`, "white", { options: COLOURS }],
    ...kc ? [[`${k2}_mode`, `${label} mode`, "programmed", { options: ["programmed", "follow_load", "push_release"] }]] : []
  ];
}).flat();
function demoSettings(model) {
  switch (model) {
    case "C4-DIM1-Z":
      return [...DIMMING, PADDLE_LOCAL_CONTROL, ...paddleLeds(false), ...ledLevels(false)];
    case "C4-APD120":
    case "C4-FPD120":
      return [...DIMMING, ...BEHAVIOUR, ...paddleLeds(true), ...ledLevels(true), ...MULTICLICK, TX_POWER];
    case "C4-SW120277":
      return [PADDLE_LOCAL_CONTROL, ...BEHAVIOUR, ...paddleLeds(true), ...ledLevels(true), ...MULTICLICK, TX_POWER];
    case "C4-KC120277":
      return [
        ...ledLevels(true),
        ...keypadLeds(7, true),
        ["backlight_color", "Backlight colour", "blue", { options: COLOURS }],
        ["backlight_brightness", "Backlight brightness", "100", PCT],
        ...MULTICLICK,
        TX_POWER
      ];
    case "C4-KD120":
      return [
        ...DIMMING,
        // its big button toggles the load, as every button does from the factory; the others only send their taps
        ...[1, 4, 5, 6].map(
          (p) => [
            `button_position_${p}_behaviour`,
            `Position ${p} button behaviour`,
            p === 1 ? "toggle" : "event_only",
            { options: ["load_on", "load_off", "toggle", "momentary", "event_only"] }
          ]
        ),
        ...ledLevels(true),
        ...keypadLeds(6, true),
        ["backlight_color", "Backlight colour", "blue", { options: COLOURS }],
        ["backlight_brightness", "Backlight brightness", "100", PCT],
        ...MULTICLICK,
        TX_POWER
      ];
    case "C4-KP2-Z":
      return [...ledLevels(true), ...keypadLeds(2, false)];
    case "C4-KP3-Z":
      return [...ledLevels(true), ...keypadLeds(3, false)];
    case "C4-KP6-Z":
      return [...ledLevels(true), ...keypadLeds(6, false)];
    default:
      return [];
  }
}
function demoSnapshot(fixtures, now = Date.now()) {
  const devices = [];
  const entities2 = [];
  const states = {};
  const automations = [];
  let n = 0;
  const addDevice = (model, name, events2 = true) => {
    n++;
    const ieee = `0x000fff00${n.toString(16).padStart(8, "0")}`;
    const id = `${n.toString(16).padStart(32, "0")}`;
    const d = {
      id,
      name,
      name_by_user: null,
      model: MODEL_NAMES[model],
      model_id: model,
      manufacturer: "Control4",
      area_id: `area_${n * 7 % AREAS.length}`,
      identifiers: [["mqtt", `zigbee2mqtt_${ieee}`]]
    };
    devices.push(d);
    if (events2) {
      const entity_id = `event.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_control4_events`;
      entities2.push({ entity_id, device_id: id, unique_id: `${ieee}_control4_event`, platform: "mqtt", disabled_by: null });
      states[entity_id] = { state: "unknown", attributes: { friendly_name: `${name} Control4 events` } };
    }
    const slug2 = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const own = model === "C4-4SF120" ? [[`fan.${slug2}`, name]] : model === "LOZ-5S1-W" ? [
      [`switch.${slug2}_1`, `${name} 1`],
      [`switch.${slug2}_2`, `${name} 2`]
    ] : model === "LOZ-5D1-W" ? [
      [`light.${slug2}_1`, `${name} 1`],
      [`light.${slug2}_2`, `${name} 2`]
    ] : model === "C4-SW120277" || model === "C4-FS1-Z" || model === "C4-V-ROSW120" ? [[`switch.${slug2}`, name]] : /^C4-(K|SR)/.test(model) && model !== DEMO_UNKNOWN_MODEL && model !== "C4-KD120" || model === GENERIC_MODEL ? [] : [[`light.${slug2}`, name]];
    for (const [entity_id, friendly] of own) {
      entities2.push({ entity_id, device_id: id, unique_id: `${ieee}_${entity_id}`, platform: "mqtt", disabled_by: null, entity_category: null });
      const r = rand(entity_id);
      const on = r < 0.4;
      states[entity_id] = {
        state: on ? "on" : "off",
        attributes: { friendly_name: friendly, ...on && entity_id.startsWith("light.") ? { brightness: Math.round(30 + r * 500) % 256 } : {} }
      };
    }
    for (const [key, label, state, attributes] of demoSettings(model)) {
      const domain = attributes.options ? "select" : key === "paddle_local_control" ? "switch" : "number";
      const entity_id = `${domain}.${slug2}_${key}`;
      entities2.push({
        entity_id,
        device_id: id,
        unique_id: `${ieee}_${domain === "switch" ? "switch_" : ""}${key}_zigbee2mqtt`,
        platform: "mqtt",
        disabled_by: null,
        entity_category: "config",
        original_name: label
      });
      states[entity_id] = { state, attributes: { ...attributes, friendly_name: `${name} ${label}` } };
    }
    const seen = n % 3 === 0 || /^C4-SR/.test(model);
    const readings2 = [
      ["last_seen", "Last seen", new Date(now - Math.round(rand(`${name} seen`) * 90) * 6e4).toISOString(), { device_class: "timestamp" }],
      ["linkquality", "Linkquality", String(40 + Math.round(rand(`${name} lqi`) * 200)), { unit_of_measurement: "lqi", state_class: "measurement" }]
    ];
    for (const [key, label, state, attributes] of readings2) {
      const entity_id = `sensor.${slug2}_${key}`;
      entities2.push({
        entity_id,
        device_id: id,
        unique_id: `${ieee}_${key}_zigbee2mqtt`,
        platform: "mqtt",
        disabled_by: seen ? null : "integration",
        entity_category: "diagnostic",
        original_name: label
      });
      if (seen) states[entity_id] = { state, attributes: { ...attributes, friendly_name: `${name} ${label}` } };
    }
    return d;
  };
  fixtures.forEach((inputs, i) => {
    const keys = Object.keys(inputs);
    const model = keys.some((k2) => /^b[3-6]_/.test(k2)) ? "C4-KC120277" : i === 13 ? "C4-APD120" : "C4-DIM1-Z";
    const name = model === "C4-KC120277" ? `Keypad ${i + 1}` : `Dimmer ${i + 1}`;
    const d = addDevice(model, name);
    if (model === "C4-DIM1-Z" && keys.some((k2) => /^b[12]_targets$/.test(k2) && inputs[k2].length)) {
      const slug2 = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      states[`switch.${slug2}_paddle_local_control`].state = "off";
      states[`light.${slug2}`] = { state: "on", attributes: { friendly_name: name, brightness: 255 } };
    }
    automations.push({
      id: `c4_device_demo_${i + 1}`,
      entity_id: `automation.demo_${i + 1}`,
      alias: name,
      enabled: true,
      path: "control4/c4_device.yaml",
      inputs: { ...inputs, ...DEMO_SET_UPS[i + 1], c4_device: d.id }
    });
  });
  for (const model of ["C4-KP6-Z", "C4-KP3-Z", "C4-4SF120", "LOZ-5S1-W", "C4-SW120277", "C4-FS1-Z"])
    addDevice(model, `New ${MODEL_NAMES[model].replace("Control4 ", "")}`);
  addDevice("C4-DIM1-Z", "Old extension dimmer", false);
  const remoteAutomations = [];
  const addRemote = (model, name, area, screen, battery) => {
    const d = addDevice(model, name);
    d.area_id = `area_${area}`;
    const slug2 = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const ieee = d.identifiers[0][1].slice("zigbee2mqtt_".length);
    const texts = [
      ["room_name", "LCD room", screen.room],
      ["active_source", "LCD source", screen.source],
      ...screen.color ? [["color", "Text colour", screen.color]] : []
    ];
    for (const [key, label, state] of texts) {
      const entity_id = `text.${slug2}_${key}`;
      entities2.push({ entity_id, device_id: d.id, unique_id: `${ieee}_${key}`, platform: "mqtt", disabled_by: null, entity_category: "config" });
      states[entity_id] = { state, attributes: { friendly_name: `${name} ${label}` } };
    }
    entities2.push({
      entity_id: `sensor.${slug2}_battery`,
      device_id: d.id,
      unique_id: `${ieee}_battery_zigbee2mqtt`,
      platform: "mqtt",
      disabled_by: null,
      entity_category: "diagnostic"
    });
    states[`sensor.${slug2}_battery`] = {
      state: String(battery),
      attributes: { device_class: "battery", unit_of_measurement: "%", state_class: "measurement", friendly_name: `${name} Battery` }
    };
    return d;
  };
  const remoteAutomation = (blueprint, id, alias, inputs) => remoteAutomations.push({ id, entity_id: `automation.${id}`, alias, enabled: true, path: `control4/${blueprint}.yaml`, inputs, blueprint });
  const box = "media_player.living_room_tv_box";
  const tv = "media_player.bedroom_tv";
  const sr260 = addRemote("C4-SR260", "Living room remote", 2, { room: "Living room", source: "YouTube", color: "#00ff00" }, 84);
  remoteAutomation("c4_remote", "c4_remote_living_room_remote", "Living room remote", {
    remote: sr260.id,
    preset: "apple_tv",
    remote_target: "remote.living_room_tv_box",
    volume_target: box,
    watch_action: [{ action: "media_player.turn_on", target: { entity_id: box } }],
    room_off_action: [{ action: "media_player.turn_off", target: { entity_id: box } }],
    screen_player: box,
    dark_entity: "binary_sensor.dark_inside",
    alert_entities: ["lock.front_door"],
    menu_1_key: "list",
    menu_1_title: "Lights",
    menu_1_kind: "entities",
    menu_1_entities: ["light.light_1", "light.light_2", "scene.dinner"]
  });
  const sr250 = addRemote("C4-SR250B", "Bedroom remote", 4, { room: "Bedroom 1", source: "" }, 61);
  remoteAutomation("c4_sr250_media_player", "bedroom_remote_tv", "Bedroom remote: TV", {
    remote: sr250.id,
    nav_remote: "remote.bedroom_tv",
    transport_player: tv,
    volume_player: tv
  });
  remoteAutomation("c4_sr250_menu", "bedroom_remote_menus", "Bedroom remote: menus", { remote: sr250.id, watch_player: tv });
  remoteAutomation("c4_sr250_room_display", "bedroom_remote_room", "Bedroom remote: room", { remote: sr250.id });
  addRemote("C4-SR260", "Office remote", 9, { room: "Office", source: "" }, 12);
  const unplugged = addDevice("C4-DIM1-Z", "Unplugged dimmer");
  for (const e of entities2) {
    if (e.device_id !== unplugged.id || e.unique_id.endsWith("_control4_event")) continue;
    e.disabled_by = null;
    states[e.entity_id] = {
      state: "unavailable",
      attributes: { friendly_name: states[e.entity_id]?.attributes?.friendly_name ?? `${unplugged.name} ${e.original_name}` }
    };
  }
  Object.entries(LIKE_KEYPAD_1).forEach(([name, inputs], i) => {
    const d = addDevice("C4-KC120277", name);
    const number2 = fixtures.length + i + 1;
    if (inputs)
      automations.push({
        id: `c4_device_demo_${number2}`,
        entity_id: `automation.demo_${number2}`,
        alias: name,
        enabled: true,
        path: "control4/c4_device.yaml",
        inputs: { ...inputs, c4_device: d.id }
      });
  });
  addDevice("C4-KP2-Z", `New ${MODEL_NAMES["C4-KP2-Z"].replace("Control4 ", "")}`);
  const joined = addDevice(GENERIC_MODEL, "Just joined", false);
  entities2.push({
    entity_id: "sensor.just_joined_reported_model",
    device_id: joined.id,
    unique_id: `${joined.identifiers[0][1].replace("zigbee2mqtt_", "")}_reported_model_zigbee2mqtt`,
    platform: "mqtt",
    disabled_by: null,
    entity_category: "diagnostic"
  });
  states["sensor.just_joined_reported_model"] = { state: "unknown", attributes: { friendly_name: "Just joined Reported model" } };
  for (const model of ["C4-FPD120", "LOZ-5D1-W", "C4-V-ROSW120"]) addDevice(model, `New ${MODEL_NAMES[model].replace("Control4 ", "")}`);
  addDevice(DEMO_UNKNOWN_MODEL, DEMO_UNKNOWN_NAME);
  addDevice("C4-KD120", `New ${MODEL_NAMES["C4-KD120"].replace("Control4 ", "")}`);
  for (const [e, name, state, attributes] of [
    [box, "Living room TV box", "playing", { app_name: "YouTube", supported_features: 1 | 4 | 8 | 16 | 32 | 256 | 4096 | 16384 }],
    ["remote.living_room_tv_box", "Living room TV box", "on", {}],
    [tv, "Bedroom TV", "off", { supported_features: 4 | 8 | 128 | 256 }],
    ["remote.bedroom_tv", "Bedroom TV", "off", {}],
    ["binary_sensor.dark_inside", "Dark inside", "off", {}],
    ["lock.front_door", "Front door", "locked", {}]
  ])
    states[e] = { state, attributes: { friendly_name: name, ...attributes } };
  const idOf = (name) => devices.find((d) => d.name === name)?.id ?? "";
  const ledAlert = (id, alias, input) => ({
    id,
    entity_id: `automation.${id}`,
    alias,
    enabled: true,
    path: "control4/c4_kp_led_notify.yaml",
    inputs: input
  });
  const ledAlerts = [
    ledAlert("c4_led_alert_garage_door_open", "Garage door open", {
      keypads: [idOf("Dimmer 20")],
      watch_entities: ["binary_sensor.garage_door"],
      buttons: "2",
      effect: "pulse",
      color: "red",
      speed: 150,
      brightness: 60,
      priority: 30
    }),
    ledAlert("c4_led_alert_front_door_unlocked", "Front door unlocked", {
      keypads: [idOf("Dimmer 12"), idOf("Keypad 1")],
      watch_entities: ["lock.front_door"],
      trigger_to: "unlocked",
      buttons: "button_2",
      effect: "solid",
      color: "amber",
      brightness: 60,
      night_brightness: 15,
      night_entity: "input_boolean.night_mode",
      priority: 30
    }),
    ledAlert("c4_led_alert_washer_finished", "Washer finished", {
      keypads: [idOf("Dimmer 2")],
      watch_entities: ["binary_sensor.washer_finished"],
      buttons: "2",
      effect: "solid",
      color: "orange",
      speed: 400,
      lead_in: 6,
      brightness: 70,
      night_brightness: 15,
      night_entity: "input_boolean.night_mode",
      priority: 20
    })
  ];
  for (const [e, name, state] of [
    ["binary_sensor.garage_door", "Garage door", "on"],
    ["binary_sensor.washer_finished", "Washer finished", "on"],
    ["input_boolean.night_mode", "Night mode", "off"]
  ])
    states[e] = { state, attributes: { friendly_name: name } };
  for (const a of automations)
    for (const m of JSON.stringify(a.inputs).matchAll(/\b(light|switch|fan|input_boolean|select|script|timer|input_number)\.[a-z0-9_]+\b/g)) {
      const e = m[0];
      if (states[e] || /\.(turn_on|turn_off|toggle|increase_speed|decrease_speed|cancel|start|apply|reload)$/.test(e)) continue;
      const r = rand(e);
      const on = r < 0.45;
      states[e] = {
        state: e.startsWith("select.") ? "Green" : e.startsWith("input_number.") ? String(Math.round(r * 100)) : on ? "on" : "off",
        attributes: { friendly_name: titled(e), ...e.startsWith("light.") && on ? { brightness: Math.round(40 + r * 400) % 256 } : {} }
      };
    }
  states["light.light_36"] = { state: "on", attributes: { friendly_name: titled("light.light_36"), brightness: 64 } };
  states["light.reading_lamp"] = { state: "off", attributes: { friendly_name: "Reading lamp" } };
  for (const a of [...automations, ...remoteAutomations, ...ledAlerts])
    states[a.entity_id ?? ""] = { state: "on", attributes: { friendly_name: a.alias, id: a.id } };
  for (const [e, name] of [
    ["script.goodnight", "Goodnight"],
    ["script.movie_time", "Movie time"],
    ["scene.dinner", "Dinner"],
    ["scene.bright", "Bright"]
  ])
    states[e] = { state: "off", attributes: { friendly_name: name } };
  const others = demoOthers();
  for (const a of others) states[a.entityId] = { state: a.enabled ? "on" : "off", attributes: { friendly_name: a.alias, id: a.id } };
  return {
    devices,
    areas: AREAS.map((name, i) => ({ area_id: `area_${i}`, name })),
    entities: entities2,
    states,
    automations,
    remoteAutomations,
    ledAlerts,
    automationIds: [...automations, ...remoteAutomations, ...ledAlerts, ...others].flatMap((a) => a.id ? [a.id] : []),
    others,
    // every device is on the first Zigbee2MQTT instance (z2m-demo.ts); the first keypad's keycaps are set (five, the
    // last double height), and those of the keypads fitted like it; the others' are not
    z2m: Object.fromEntries(
      devices.map((d) => {
        const ieee = d.identifiers[0][1].slice("zigbee2mqtt_".length);
        const options = d.name === "Keypad 1" || (d.name ?? "") in LIKE_KEYPAD_1 ? KEYPAD_1_KEYCAPS : d.model_id === DEMO_UNKNOWN_MODEL ? DEMO_UNKNOWN_OPTIONS : d.model_id === "C4-KD120" ? DEMO_KD120_OPTIONS : {};
        return [ieee, { base: "zigbee2mqtt", options }];
      })
    )
  };
}
var demoDevice = (n) => ({ id: n.toString(16).padStart(32, "0"), ieee: `0x000fff00${n.toString(16).padStart(8, "0")}` });
function holdAutomation(id, alias, ieee, slots, actions) {
  return {
    id,
    entityId: `automation.${id}`,
    alias,
    enabled: true,
    config: {
      id,
      alias,
      triggers: [{ trigger: "mqtt", topic: "control4/event" }],
      conditions: [
        {
          condition: "template",
          value_template: `{{ trigger.payload_json.get('ieee') == '${ieee}' and trigger.payload_json.get('command') in ['remote_button_long_press', 'remote_button_long_release'] }}`
        }
      ],
      actions: [
        { variables: { slots, evt: "{{ trigger.payload_json }}" } },
        { condition: "template", value_template: "{{ evt.get('button') in slots }}" },
        ...actions
      ],
      mode: "restart"
    }
  };
}
function demoOthers() {
  const keypad1 = demoDevice(1);
  const dimmer20 = demoDevice(20);
  return [
    holdAutomation(
      "keypad_1_hold_to_dim",
      "Keypad 1 hold to dim",
      keypad1.ieee,
      {
        button_1: ["light.light_1"],
        button_2: ["light.light_2", "light.light_3"],
        button_4: ["light.light_6"],
        button_5: ["light.light_1", "light.light_2"]
      },
      [{ action: "mqtt.publish", data: { topic: "zigbee2mqtt/group_1/set", payload: '{"brightness_move": 70}' } }]
    ),
    holdAutomation("dimmer_20_fan_hold", "Dimmer 20 hold for fan speed", dimmer20.ieee, { button_1: "up", button_2: "down" }, [
      { action: "fan.increase_speed", target: { entity_id: "fan.fan_1" } }
    ]),
    {
      // the APD120's LED colours by day and night, written out before its c4_device automation watched its light
      id: "dimmer_14_led_look",
      entityId: "automation.dimmer_14_led_look",
      alias: "Dimmer 14 LED look",
      enabled: true,
      config: {
        id: "dimmer_14_led_look",
        alias: "Dimmer 14 LED look",
        triggers: [{ trigger: "state", entity_id: "light.dimmer_14" }],
        actions: [
          {
            action: "mqtt.publish",
            data: {
              topic: `control4/${demoDevice(14).ieee}/set`,
              payload: `{"led_status": {"buttons": "button_1,button_2", "color": "{{ 'Cyan' if is_state('light.dimmer_14', 'on') else 'Magenta' }}"}}`
            }
          }
        ]
      }
    },
    {
      id: "downstairs_activity",
      entityId: "automation.downstairs_activity",
      alias: "Downstairs activity",
      enabled: true,
      config: {
        id: "downstairs_activity",
        alias: "Downstairs activity",
        use_blueprint: { path: "custom/activity_timer.yaml", input: { c4_devices: [keypad1.id, dimmer20.id], minutes: 30 } }
      }
    }
  ];
}
var DEMO_LOOKS = {
  [9 .toString(16).padStart(32, "0")]: { finish: "Black", engravings: { "1": "Hall", "2": "Stairs", "3": "Porch lights", "4": "Good night" } },
  [1 .toString(16).padStart(32, "0")]: { finish: "Light Almond" }
};

// src/model/report-clean.ts
var NAME_KINDS = ["person", "area", "device", "entity"];
var SHORTEST_NAME = 3;
var OWN_WORDS = [
  "Home Assistant",
  "Control4 Studio",
  "control4-z2m",
  "Zigbee2MQTT",
  "Control4",
  "Zigbee",
  "MQTT",
  "Studio",
  "c4_device",
  "c4_remote",
  "c4_kp_led_notify",
  "/home/",
  "/Users/"
];
var escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var whole2 = (alternatives) => `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`;
var ownWord = (name) => OWN_WORDS.some((w) => w.toLowerCase() === name.toLowerCase());
var isName = (name) => name.length >= SHORTEST_NAME && new RegExp("\\p{L}", "u").test(name) && !ownWord(name);
function nameTable(known) {
  const labels = /* @__PURE__ */ new Map();
  for (const kind of NAME_KINDS) {
    (known[kind] ?? []).forEach((names2, i) => {
      for (const raw of names2) {
        const name = raw?.trim().replace(/\s+/g, " ");
        if (!name || !isName(name) || labels.has(name.toLowerCase())) continue;
        labels.set(name.toLowerCase(), [name, `${kind} ${i + 1}`]);
      }
    });
  }
  return [...labels.values()].sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]));
}
var TLDS = "com|net|org|io|dev|app|cloud|local|lan|internal|localdomain|arpa|casa|info|biz|co|uk|de|nl|fr|eu|ca|au|ch|se|dk|fi|es|pl|nz|xyz|online|site|tech";
var HEX4 = "[0-9a-f]{1,4}";
var V4 = "(?:\\d{1,3}\\.){3}\\d{1,3}";
var SECRET_KEY = "(?<![a-z0-9])((?:[a-z0-9]+[_-]){0,3}(?:token|api[_-]?key|password|passwd|secret|auth))";
var RULES = [
  // a home folder names its owner
  [/(\/(?:home|Users)\/)[^/\s]+/g, "$1[user]"],
  [/(\b[A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s]+/gi, "$1[user]"],
  // secrets: an Authorization header's value, a JWT (Home Assistant's long-lived tokens are JWTs), a key's value
  [/\b(Bearer)\s+[\w.~+/=-]+/gi, "$1 [token]"],
  [/\b(Authorization\\?["']?\s*[:=]\s*\\?["']?(?:Basic|Digest))\s+[^"'\r\n]+/gi, "$1 [token]"],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]"],
  // (a quoted value whole, with its spaces)
  [new RegExp(`${SECRET_KEY}(\\\\?["']?\\s*[:=]\\s*)(["'])(?:(?!\\3)[^\\r\\n])+\\3`, "gi"), "$1$2$3[token]$3"],
  [new RegExp(`${SECRET_KEY}(\\\\?["']?\\s*[:=]\\s*\\\\?["']?)[^\\s"',;}&]+`, "gi"), "$1$2[token]"],
  // addresses: web addresses (not a file's, which says where code is), email addresses
  [/\b(?!file:)[a-z][a-z0-9+.-]*:\/\/[^\s"'<>()[\]]+/gi, "[url]"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
  // a Zigbee IEEE address keeps its last four hex digits, as Zigbee2MQTT writes it and as ZHA does (00:0f:…)
  [/\b0x[0-9a-f]{12}([0-9a-f]{4})\b/gi, "0x\u2026$1"],
  [/\b(?:[0-9a-f]{2}:){6}([0-9a-f]{2}:[0-9a-f]{2})\b/gi, "\u2026:$1"],
  [/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, "[mac]"],
  // IPv6 (in full, or shortened with ::, maybe ending in an IPv4 address), then IPv4, each with a port if it has one
  [
    new RegExp(
      `(?<![\\w:])(?:(?:${HEX4}:){7}${HEX4}|(?:${HEX4}:)+:(?:${HEX4}(?::${HEX4})*)?|::${HEX4}(?::${HEX4})*)(?::${V4})?(?:%\\w+)?(?::\\d{1,5})?(?!\\w|:[0-9a-f:]|\\.\\d)`,
      "gi"
    ),
    "[ip]"
  ],
  [new RegExp(`(?<![\\d.])${V4}(?::\\d{1,5})?(?!\\.?\\d)`, "g"), "[ip]"],
  // the host a failed look-up names, whatever it is called
  [/\b(ENOTFOUND|EAI_AGAIN)\s+[^\s[\]]+/g, "$1 [host]"],
  // host names: with a top-level domain, or a name and a port (core-mosquitto:1883, localhost:8123), but not a file's
  // name in a path or a stack, with its line and column (/app/server.mjs:120:7)
  [new RegExp(`\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${TLDS})\\b(?::\\d{1,5})?`, "gi"), "[host]"],
  [/(?<![/\\])\b(?:localhost|[a-z][a-z0-9]*(?:[.-][a-z0-9]+)+):\d{2,5}\b(?!:\d)/gi, "[host]"],
  // ids and secrets as long runs: Home Assistant's 32-hex ids, longer hex, long runs of mixed-case letters and digits
  [/\b[0-9a-f]{32}\b/gi, "[id]"],
  [/\b[0-9a-f]{33,}\b/gi, "[token]"],
  [/(?<![\w+/=-])(?=[\w+/=-]*[A-Z])(?=[\w+/=-]*[a-z])(?=[\w+/=-]*\d)[\w+/=-]{32,}/g, "[token]"]
];
var INSIDE_IDS = [/(?<![0-9a-z])0x[0-9a-f]{12}([0-9a-f]{4})(?![0-9a-f])/gi, "0x\u2026$1"];
var finders = /* @__PURE__ */ new WeakMap();
function finderOf(table) {
  if (!finders.has(table)) {
    const all = [...table, ...OWN_WORDS.map((w) => [w, null])].sort((a, b) => b[0].length - a[0].length);
    const find = new RegExp(whole2(all.map(([n]) => escaped(n).replace(/ /g, "\\s+")).join("|")), "giu");
    finders.set(table, table.length ? { find, label: new Map(all.map(([n, l]) => [n.toLowerCase(), l])) } : null);
  }
  return finders.get(table);
}
function cleanText(text2, table = []) {
  let out = text2;
  for (const [rule, by] of RULES) out = out.replace(rule, by);
  const f = finderOf(table);
  if (f)
    out = out.replace(f.find, (m) => {
      const label = f.label.get(m.toLowerCase().replace(/\s+/g, " "));
      return label === null ? m : label ?? "[name]";
    });
  return out.replace(...INSIDE_IDS);
}

// src/model/device-test.ts
var QUESTIONS = [
  "c4.sy.fwv",
  "c4.dmx.btn 00 01",
  "c4.dmx.btn 03 01",
  "c4.dmx.btn 04 01",
  "c4.dmx.btn 05 01",
  ...[0, 1, 2, 3, 4, 5].flatMap((led) => [`c4.dmx.led 0${led} 00`, `c4.dmx.led 0${led} 01`]),
  "c4.dmx.dim",
  "c4.dmx.warn 00",
  "c4.dmx.pwr"
];
var BYTE = "[0-9a-f]{2}";
var READ_ONLY_QUESTIONS = [
  /^c4\.sy\.fwv$/,
  new RegExp(`^c4\\.dmx\\.btn ${BYTE} ${BYTE}$`),
  new RegExp(`^c4\\.dmx\\.led ${BYTE} ${BYTE}$`),
  /^c4\.dmx\.dim$/,
  new RegExp(`^c4\\.dmx\\.warn ${BYTE}$`),
  /^c4\.dmx\.pwr$/
];
function isReadOnlyQuestion(q) {
  return typeof q === "string" && q.length <= 40 && READ_ONLY_QUESTIONS.some((r) => r.test(q));
}
var namespaceOf = (q) => q.split(" ")[0];
function replyIn(statePayload) {
  let state;
  try {
    state = JSON.parse(statePayload);
  } catch {
    return null;
  }
  const r = state?.c4_reply;
  if (!r || typeof r !== "object" || typeof r.namespace !== "string") return null;
  return {
    sequence: String(r.sequence ?? ""),
    status: String(r.status ?? ""),
    namespace: r.namespace,
    data: Array.isArray(r.data) ? r.data.map(String) : [],
    raw_text: String(r.raw_text ?? "")
  };
}
var replyKey = (r) => `${r.sequence} ${r.raw_text}`;
function answerTo(question, statePayload, seen) {
  const r = replyIn(statePayload);
  return r && !seen.has(replyKey(r)) && r.namespace === namespaceOf(question) ? r : null;
}
var GESTURES2 = {
  tap: { label: "Tap", say: "Tap it once", waitMs: 8e3, ends: "single" },
  double: { label: "Double-tap", say: "Double-tap it", waitMs: 8e3, ends: "double" },
  hold: { label: "Hold", say: "Hold it for 3 seconds, then let go", waitMs: 12e3, ends: "hold_release" }
};
var LONGEST_LISTEN = 15e3;
var AFTER_END = 600;
function isGesture(g) {
  return typeof g === "string" && Object.hasOwn(GESTURES2, g);
}
function endsPress(gesture, button, h) {
  return h.source === "zigbee2mqtt" && h.action === `button_${button}_${GESTURES2[gesture].ends}`;
}
var WHO_KEYS = /* @__PURE__ */ new Set(["ieee", "device", "base", "friendly_name"]);
function heardFrom(payload, at) {
  let e;
  try {
    e = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const kept = Object.fromEntries(Object.entries(e).filter(([k2]) => !WHO_KEYS.has(k2)));
  const action = typeof kept.action === "string" ? kept.action : void 0;
  const button = typeof kept.button === "string" || typeof kept.button === "number" ? kept.button : void 0;
  return { at, source: "zigbee2mqtt", action, button, payload: kept };
}
var ANY_POSITIONS = [1, 2, 3, 4, 5, 6];
function positionsOf(layout, actions) {
  const sorted = (ns) => [...new Set(ns)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 16).sort((a, b) => a - b);
  if (typeof layout === "string") {
    const ns = sorted(
      layout.split(/[\s,]+/).filter(Boolean).map(Number)
    );
    if (ns.length) return { positions: ns, from: "layout" };
  }
  const named = sorted(actions.flatMap((a) => /^button_(\d+)_/.exec(a)?.slice(1).map(Number) ?? []));
  if (named.length) return { positions: named, from: "actions" };
  return { positions: ANY_POSITIONS, from: "unknown" };
}

// src/server/demo-test-device.ts
function demoUntested(snap) {
  return listUnsupported(snap).flatMap((u) => {
    const d = snap.devices.find((x) => x.id === u.id);
    const ieee = d && ieeeOf(d);
    if (!d || !ieee) return [];
    const answers = d.model_id === DEMO_UNKNOWN_MODEL;
    const z = snap.z2m[ieee];
    const positions = answers ? positionsOf(z?.options.button_layout, []).positions : [];
    return [{ id: d.id, ieee, name: d.name ?? ieee, model: d.model_id ?? "", base: z?.base ?? "zigbee2mqtt", positions, answers }];
  });
}
var KD120 = control4_z2m_default.models.find((m) => m.model === "C4-KD120");
function definitionOf(d) {
  if (d.model === GENERIC_MODEL)
    return {
      model: GENERIC_MODEL,
      vendor: "Control4",
      description: "Control4 device (model not known yet)",
      exposes: [{ type: "enum", name: "action", property: "action", values: [] }]
    };
  return {
    model: d.model,
    vendor: "Control4",
    description: "Keypad dimmer (untested)",
    exposes: [
      {
        type: "light",
        features: [
          { name: "state", property: "state" },
          { name: "brightness", property: "brightness" }
        ]
      },
      { type: "enum", name: "action", property: "action", values: Object.keys(KD120?.actions ?? {}) },
      ...["power", "voltage", "energy", "linkquality"].map((p) => ({ type: "numeric", name: p, property: p }))
    ]
  };
}
function madeUpAnswer(question) {
  const [ns, ...args] = question.split(" ");
  if (ns === "c4.sy.fwv") return ["05", "02", "1c"];
  if (ns === "c4.dmx.btn") return [...args, args[0] === "00" ? "01" : "00"];
  if (ns === "c4.dmx.led") return [...args, args[1] === "00" ? "000000" : "0000ff"];
  if (ns === "c4.dmx.dim") return ["00", "64"];
  if (ns === "c4.dmx.warn") return [...args, "00"];
  return ["00"];
}
var PRESSES = {
  tap: [
    ["press", 200],
    ["release", 320],
    ["fast_single", 600],
    ["single", 900]
  ],
  double: [
    ["press", 200],
    ["release", 300],
    ["press", 420],
    ["release", 520],
    ["fast_double", 800],
    ["double", 1100]
  ],
  hold: [
    ["press", 200],
    ["hold", 700],
    ["hold_release", 1e3]
  ]
};
function demoTestDevices(inner, devices, pressed) {
  const subs = /* @__PURE__ */ new Set();
  const deliver = (topic, payload) => {
    for (const s of [...subs]) if (s.topic === topic) s.fn(topic, payload);
  };
  const later = (ms, fn) => setTimeout(fn, ms).unref?.();
  let sequence = 64;
  const deviceList = (base) => JSON.stringify(
    devices.filter((d) => d.base === base).map((d) => ({ ieee_address: d.ieee, friendly_name: d.name, software_build_id: null, definition: definitionOf(d) }))
  );
  const handles = (topic) => devices.some((d) => topic === `${d.base}/bridge/devices` || topic === `${d.base}/${d.name}` || topic === `${control4_z2m_default.sharedTopic}/${d.ieee}/event`);
  return {
    async subscribe(topic, fn) {
      if (!handles(topic)) return inner.subscribe(topic, fn);
      const sub = { topic, fn };
      subs.add(sub);
      const base = topic.slice(0, -"/bridge/devices".length);
      if (topic.endsWith("/bridge/devices")) later(50, () => fn(topic, deviceList(base)));
      return () => subs.delete(sub);
    },
    async publish(topic, payload) {
      const d = devices.find((x) => topic === `${x.base}/${x.name}/set/c4_get`);
      if (!d) return inner.publish(topic, payload);
      if (!d.answers) return;
      const seq = (sequence++ & 65535).toString(16).padStart(4, "0");
      const [ns] = payload.split(" ");
      const data = madeUpAnswer(payload);
      const reply = { sequence: seq, status: "000", namespace: ns, data, raw_text: `0r${seq} 000 ${ns} ${data.join(" ")}` };
      later(120, () => deliver(`${d.base}/${d.name}`, JSON.stringify({ state: "ON", brightness: 128, linkquality: 120, c4_reply: reply })));
    },
    cue(ieee, button, gesture) {
      const d = devices.find((x) => x.ieee === ieee);
      if (!d?.positions.includes(button)) return;
      for (const [suffix, ms] of PRESSES[gesture]) {
        const gestureName = suffix;
        const command = control4_z2m_default.gestures[gestureName];
        const event = {
          ieee,
          device: d.name,
          model: d.model,
          action: `button_${button}_${suffix}`,
          button: `button_${button}`,
          gesture: suffix,
          command,
          button_id: button - 1,
          base: d.base,
          event_type: command
        };
        later(ms, () => {
          deliver(`${control4_z2m_default.sharedTopic}/${ieee}/event`, JSON.stringify(event));
          pressed?.(d.id, button, command);
        });
      }
    }
  };
}

// src/server/report.ts
function knownNames(snap) {
  const friendly = (entity) => {
    const name = snap.states[entity]?.attributes?.friendly_name;
    return typeof name === "string" ? name : void 0;
  };
  const ids = [.../* @__PURE__ */ new Set([...snap.entities.map((e) => e.entity_id), ...Object.keys(snap.states)])].sort();
  const registered = new Map(snap.entities.map((e) => [e.entity_id, e]));
  const isPerson = (e) => e.startsWith("person.");
  const namesOf = (e) => [e, friendly(e), registered.get(e)?.name];
  return {
    person: ids.filter(isPerson).map(namesOf),
    area: snap.areas.map((a) => [a.name, a.area_id]),
    device: snap.devices.map((d) => [d.name_by_user, d.name]),
    entity: ids.filter((e) => !isPerson(e)).map(namesOf)
  };
}
function serverReport(facts) {
  const names2 = facts.snap ? nameTable(knownNames(facts.snap)) : [];
  return {
    studio: facts.studio,
    mode: facts.mode,
    homeAssistant: facts.homeAssistant ?? null,
    zigbee2mqtt: (facts.zigbee2mqtt?.instances ?? []).map((i) => ({ zigbee2mqtt: i.z2mVersion ?? null, control4z2m: i.version ?? null })),
    log: facts.log.map((l) => ({ ...l, text: cleanText(l.text, names2) })),
    names: names2
  };
}

// src/server/device-test.ts
var TEST_WAITS = { devices: 4e3, settle: 300, answer: 5e3 };
function exposesOf(exposes) {
  const words = [];
  let actions = [];
  for (const e of exposes) {
    const name = e.property ?? e.name ?? e.type ?? "?";
    if (e.features?.length)
      words.push(`${e.type ?? name}${e.endpoint ? ` ${e.endpoint}` : ""} (${e.features.map((f) => f.property ?? f.name).join(", ")})`);
    else if (name === "action" && Array.isArray(e.values)) {
      actions = e.values.map(String);
      words.push(`action: ${actions.length} values`);
    } else words.push(name);
  }
  return { words, actions };
}
var NOT_TESTABLE = "No Control4 device in Zigbee2MQTT that Studio can't set up has that id.";
var NO_MQTT = "No MQTT through Home Assistant: is its MQTT integration set up?";
var BUSY = "Studio is already asking or listening to this device: wait for that to finish.";
var NOT_ASKED = "Studio asks a device only the read-only questions it knows: c4.sy.fwv, c4.dmx.btn, c4.dmx.led, c4.dmx.dim, c4.dmx.warn and c4.dmx.pwr.";
function deviceTests(deps) {
  const waits2 = deps.waits ?? TEST_WAITS;
  const now = deps.now ?? Date.now;
  const busy = /* @__PURE__ */ new Set();
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  function testable(snap, id) {
    const u = listUnsupported(snap).find((x) => x.id === id && x.testable);
    const d = u && snap.devices.find((x) => x.id === id);
    const ieee = d ? ieeeOf(d) : null;
    if (!u || !ieee) return void 0;
    return { u, ieee, base: snap.z2m[ieee]?.base ?? "zigbee2mqtt", options: snap.z2m[ieee]?.options ?? {} };
  }
  async function bridgeDevice(mqtt, base, ieee) {
    let off;
    let over = false;
    try {
      return await new Promise((done) => {
        setTimeout(() => done(void 0), waits2.devices);
        mqtt.subscribe(`${base}/bridge/devices`, (_t, payload) => {
          try {
            const list3 = JSON.parse(payload);
            done(Array.isArray(list3) ? list3.find((x) => x.ieee_address?.toLowerCase() === ieee) : void 0);
          } catch {
            done(void 0);
          }
        }).then(
          (o) => {
            if (over) o();
            else off = o;
          },
          () => done(void 0)
        );
      });
    } finally {
      over = true;
      off?.();
    }
  }
  const located = /* @__PURE__ */ new Map();
  async function topicOf(mqtt, base, ieee, options) {
    const known = located.get(ieee);
    if (known) return known;
    const name = (await bridgeDevice(mqtt, base, ieee))?.friendly_name ?? (typeof options.friendly_name === "string" ? options.friendly_name : ieee);
    const topic = `${base}/${name}`;
    located.set(ieee, topic);
    return topic;
  }
  async function alone(id, fn) {
    if (busy.has(id)) return { ok: false, status: 409, error: BUSY };
    busy.add(id);
    try {
      return await fn();
    } finally {
      busy.delete(id);
    }
  }
  return {
    async who(snap, id, versions) {
      const t = testable(snap, id);
      if (!t) return { ok: false, status: 404, error: NOT_TESTABLE };
      if (!deps.mqtt) return { ok: false, status: 501, error: NO_MQTT };
      const z = await bridgeDevice(deps.mqtt, t.base, t.ieee);
      if (z?.friendly_name) located.set(t.ieee, `${t.base}/${z.friendly_name}`);
      const { words, actions } = exposesOf(z?.definition?.exposes ?? []);
      const { positions, from } = positionsOf(t.options.button_layout, actions);
      const instance = versions.overview?.instances.find((i) => i.base === t.base);
      const def = z?.definition;
      return {
        ok: true,
        value: {
          model: t.u.model,
          reportedModel: t.u.reportedModel,
          definition: def ? { model: def.model ?? "?", vendor: def.vendor ?? "?", description: def.description ?? "" } : null,
          exposes: words,
          softwareBuild: z?.software_build_id ?? null,
          studio: versions.studio,
          homeAssistant: versions.homeAssistant ?? null,
          zigbee2mqtt: instance?.z2mVersion ?? null,
          control4z2m: instance?.version ?? null,
          positions,
          positionsFrom: from,
          names: nameTable(knownNames(snap))
        }
      };
    },
    async ask(snap, id, body) {
      const question = body?.question;
      if (!isReadOnlyQuestion(question)) return { ok: false, status: 400, error: NOT_ASKED };
      const t = testable(snap, id);
      if (!t) return { ok: false, status: 404, error: NOT_TESTABLE };
      const mqtt = deps.mqtt;
      if (!mqtt) return { ok: false, status: 501, error: NO_MQTT };
      return alone(id, async () => {
        const topic = await topicOf(mqtt, t.base, t.ieee, t.options);
        const seen = /* @__PURE__ */ new Set();
        let asked;
        let answered = () => {
        };
        const answer = new Promise((done) => {
          answered = done;
        });
        const off = await mqtt.subscribe(topic, (_t, payload) => {
          if (asked === void 0) {
            const r2 = replyIn(payload);
            if (r2) seen.add(replyKey(r2));
            return;
          }
          const r = answerTo(question, payload, seen);
          if (r) answered(r);
        });
        try {
          await sleep(waits2.settle);
          asked = now();
          setTimeout(() => answered(null), waits2.answer);
          await mqtt.publish(`${topic}/set/c4_get`, question);
          const reply = await answer;
          return { ok: true, value: { question, reply, ms: now() - asked } };
        } finally {
          off();
        }
      });
    },
    async listen(snap, id, body) {
      const b = body ?? {};
      const button = b.button;
      const gesture = b.gesture;
      if (typeof button !== "number" || !Number.isInteger(button) || button < 1 || button > 16 || !isGesture(gesture))
        return { ok: false, status: 400, error: "Name a button (1 to 16) and a press: tap, double or hold." };
      const ms = typeof b.ms === "number" && Number.isFinite(b.ms) ? Math.min(Math.max(b.ms, 1e3), LONGEST_LISTEN) : GESTURES2[gesture].waitMs;
      const t = testable(snap, id);
      if (!t) return { ok: false, status: 404, error: NOT_TESTABLE };
      const mqtt = deps.mqtt;
      if (!mqtt) return { ok: false, status: 501, error: NO_MQTT };
      return alone(id, async () => {
        const heard = [];
        const from = now();
        let over = () => {
        };
        const done = new Promise((resolve) => {
          over = resolve;
          setTimeout(resolve, ms);
        });
        const offMqtt = await mqtt.subscribe(`${control4_z2m_default.sharedTopic}/${t.ieee}/event`, (_t, payload) => {
          const h = heardFrom(payload, now() - from);
          if (!h) return;
          heard.push(h);
          if (endsPress(gesture, button, h)) setTimeout(over, AFTER_END);
        });
        const offHa = deps.events?.((e) => {
          if (e.kind === "press" && e.device === id) heard.push({ at: now() - from, source: "home-assistant", event: e.event, button: e.button });
        });
        try {
          deps.cue?.(t.ieee, button, gesture);
          await done;
          return { ok: true, value: { heard: [...heard].sort((x, y) => x.at - y.at), ms: now() - from } };
        } finally {
          offMqtt();
          offHa?.();
        }
      });
    }
  };
}

// src/model/screen-preview.ts
var OFF = /* @__PURE__ */ new Set(["off", "standby", "unavailable", "unknown"]);
var ALERT = /* @__PURE__ */ new Set(["on", "open", "unlocked"]);
var GONE3 = /* @__PURE__ */ new Set(["", "unknown", "unavailable"]);
function roundHalfEven(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  return diff > 0.5 ? floor + 1 : diff < 0.5 ? floor : floor % 2 === 0 ? floor : floor + 1;
}
var cut = (text2, n) => [...text2].slice(0, Math.max(0, n)).join("").trim();
var hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
function rgbOf(value) {
  return Array.isArray(value) && value.length === 3 && value.every((c) => typeof c === "number") ? value : [255, 255, 255];
}
function shownColour(rgb) {
  const [r, g, b] = [Math.floor(rgb[0] / 32), Math.floor(rgb[1] / 32), Math.floor(rgb[2] / 64)];
  return hex([Math.round(r * 255 / 7), Math.round(g * 255 / 7), Math.round(b * 255 / 3)]);
}
function screenLook(o) {
  const s = o.settings;
  const stateOf2 = (entity) => entity ? o.states[entity]?.state ?? "unknown" : "";
  const maxLength = Number(s.max_length ?? 19);
  let room = String(s.room_name ?? "").trim();
  const helper = stateOf2(entityOf(s.room_helper));
  if (!room && !GONE3.has(helper)) room = o.areaName(helper) ?? "";
  if (!room) room = o.area ?? "";
  if (!room) room = String(s.fallback_room ?? "").trim();
  const player = entityOf(s.screen_player);
  const playState = player ? stateOf2(player) : "off";
  const attrs = player ? o.states[player]?.attributes ?? {} : {};
  const app = OFF.has(playState) ? "" : cut(String(attrs.app_name || attrs.source || ""), maxLength);
  return { line1: cut(room, maxLength), line2: s.show_app === false ? null : app, colour: o.profile.textColour ? colourOf(o, playState) : null };
}
function colourOf(o, playState) {
  const s = o.settings;
  const alerts = Array.isArray(s.alert_entities) ? s.alert_entities : [];
  const alert = alerts.some((e) => ALERT.has(o.states[String(e)]?.state ?? ""));
  const darkEntity = entityOf(s.dark_entity);
  const dark = o.dark ?? (darkEntity !== "" && o.states[darkEntity]?.state === "on");
  const fixed = Number(s.night_level ?? 40);
  const helper = entityOf(s.night_level_entity);
  const fromHelper = helper ? Number.parseFloat(o.states[helper]?.state ?? "") : Number.NaN;
  const level = helper ? Math.min(Math.max(Number.isFinite(fromHelper) ? fromHelper : fixed, 0), 100) : fixed;
  const base = rgbOf(alert ? s.alert_color : playState === "playing" ? s.playing_color : playState === "paused" ? s.paused_color : s.idle_color);
  const k2 = dark && !alert ? level / 100 : 1;
  const rgb = base.map((c, i) => {
    const v = Math.min(Math.max(roundHalfEven(c * k2), 0), 255);
    return c > 0 ? Math.max(v, i < 2 ? 32 : 64) : v;
  });
  return { sent: hex(rgb), shown: shownColour(rgb) };
}

// src/server/remotes.ts
var refOf = (a) => ({ id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled });
function automationsOf(snap, deviceId) {
  return snap.remoteAutomations.filter((a) => a.inputs[remoteInputOf(a.blueprint)] === deviceId);
}
function listRemotes(snap) {
  const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
  const out = [];
  for (const d of snap.devices) {
    const profile = remoteProfileOf(d.model_id);
    if (!profile) continue;
    const ieee = ieeeOf(d);
    const events2 = eventsEntityOf(snap, d.id, ieee);
    const all = automationsOf(snap, d.id);
    const mine = all.filter((a) => a.blueprint === "c4_remote");
    const older = all.filter((a) => a.blueprint !== "c4_remote");
    const olderNames = (list3) => [...new Set(list3.map((a) => a.blueprint))].join(", ");
    const olderOn = older.filter((a) => a.enabled);
    const health = healthOf(snap, d.id);
    const problems = healthProblems(health);
    if (!events2) problems.push(NO_EVENTS);
    if (mine.length > 1) problems.push(`${mine.length} c4_remote automations use this remote; its keys run each of them.`);
    if (mine.length && olderOn.length)
      problems.push(`Also set up with the older remote blueprints (${olderNames(olderOn)}): a key press runs both. Turn those automations off.`);
    else if (!mine.length && older.length)
      problems.push(`${OLDER_ONLY} (${olderNames(older)}). Studio edits c4_remote: open the remote and click Move to c4_remote.`);
    out.push({
      id: d.id,
      name: d.name_by_user || d.name || profile.name,
      area: d.area_id && areas.get(d.area_id) || null,
      model: profile.model,
      modelName: profile.name,
      ieee,
      automation: mine[0] ? refOf(mine[0]) : null,
      older: older.map((a) => ({ ...refOf(a), blueprint: a.blueprint })),
      eventsEntity: events2,
      problems,
      health
    });
  }
  const key = (s) => `${s.area ?? "\uFFFF"}\0${s.name}`.toLowerCase();
  return out.sort((x, y) => key(x).localeCompare(key(y)));
}
function setupOf2(snap, summary, rules) {
  const profile = remoteProfileOf(summary.model);
  const inputs = snap.remoteAutomations.find((a) => a.id === summary.automation?.id)?.inputs ?? { remote: summary.id };
  const config = readRemoteConfig(inputs, rules);
  const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
  const screen = screenLook({ profile, settings: config.settings, states: snap.states, area: summary.area, areaName: (id) => areas.get(id) ?? null });
  return { profile, inputs, config, screen };
}
function remotePreviews(snap, rules) {
  return Object.fromEntries(listRemotes(snap).map((r) => [r.id, { screen: setupOf2(snap, r, rules).screen }]));
}
function remoteDetail(snap, id, rules) {
  const summary = listRemotes(snap).find((r) => r.id === id);
  if (!summary) return void 0;
  const { profile, inputs, config, screen } = setupOf2(snap, summary, rules);
  const entities2 = {};
  for (const e of namedEntities(inputs)) {
    const s = snap.states[e];
    if (s) entities2[e] = { name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {} };
  }
  return { ...summary, profile, config, entities: entities2, areaNames: Object.fromEntries(snap.areas.map((a) => [a.area_id, a.name])), screen };
}

// src/server/export-import.ts
function keptOf({ snap, looks: looks2, backups: backups2, alertCatalogue: alertCatalogue2 }) {
  const all = looks2.all();
  const earlier = (automation) => automation ? backups2.list(automation) : [];
  const devices = listDevices(snap);
  const named = new Map(devices.map((d) => [d.id, d]));
  const kept = (d, look) => ({
    ieee: d.ieee,
    id: d.id,
    name: d.name,
    model: d.model,
    appearance: look ? all[d.id] ?? null : null,
    automation: d.automation?.id ?? null,
    earlier: earlier(d.automation?.id)
  });
  return {
    devices: devices.map((d) => kept(d, true)),
    remotes: listRemotes(snap).map((r) => kept(r, false)),
    alerts: snap.ledAlerts.map((a) => ({
      id: a.id,
      name: a.alias,
      devices: readAlert(a.inputs, alertCatalogue2).devices.map((id) => {
        const d = named.get(id);
        return { ieee: d?.ieee ?? null, id, name: d?.name ?? "", model: d?.model ?? "" };
      }),
      earlier: earlier(a.id)
    }))
  };
}
function exportFile(kept, studio, now = Date.now()) {
  return writeExport({ studio, now, ...keptOf(kept) });
}
var exportName = (file) => `control4-studio-export-${file.exported.slice(0, 10)}.json`;
var isRecord7 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function importFile(kept, body, now = Date.now()) {
  if (!isRecord7(body) || typeof body.text !== "string") return { ok: false, status: 400, error: "The page sent a request this server can't read." };
  const read2 = readExport(body.text, { now });
  if (!read2.ok) return { ok: false, status: 400, error: `${read2.error} Nothing was changed.` };
  const house = keptOf(kept);
  const here2 = (d) => ({ ...d, kept: d.earlier.map((v) => v.at) });
  const plan2 = planImport({
    file: read2.file,
    refused: read2.refused,
    here: {
      devices: house.devices.map(here2),
      remotes: house.remotes.map(here2),
      alerts: house.alerts.map((a) => ({ id: a.id, name: a.name, kept: a.earlier.map((v) => v.at) }))
    },
    replace: body.replace === true,
    keep: KEEP
  });
  if (body.apply !== true) return { ok: true, applied: false, summary: plan2.summary };
  try {
    for (const { id, look } of plan2.looks) kept.looks.set(id, look);
    for (const { automation, add } of plan2.versions) {
      for (const v of add) kept.backups.add(automation, v.at, v.config);
      kept.backups.prune(automation);
    }
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      status: 500,
      error: `Studio couldn't write everything from the file (${why}). What it wrote stays: import the file again to finish.`
    };
  }
  return { ok: true, applied: true, summary: plan2.summary };
}

// src/server/getting-started.ts
var count2 = (n, one2) => `${n} ${one2}${n === 1 ? "" : "s"}`;
function startBlueprint(status, known) {
  if (!status.readable) return { state: known ? "unread" : "missing" };
  if (status.same) return { state: "same" };
  const parts = [
    status.onlyBundled.length ? `lacks ${count2(status.onlyBundled.length, "input")} Studio's has` : "",
    status.onlyInstalled.length ? `has ${count2(status.onlyInstalled.length, "input")} Studio's doesn't` : "",
    status.changedDefaults.length ? `has ${count2(status.changedDefaults.length, "other default")}` : ""
  ].filter(Boolean);
  const differs = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return { state: "differs", ...differs ? { differs } : {} };
}
function startDevices(snap) {
  const of = (d, remote) => ({
    id: d.id,
    name: d.name,
    remote,
    base: d.ieee && snap.z2m[d.ieee]?.base || null,
    events: d.eventsEntity !== null,
    setUp: d.automation !== null
  });
  return [...listDevices(snap).map((d) => of(d, false)), ...listRemotes(snap).map((r) => of(r, true))];
}
function startFacts(snap, overview, blueprints) {
  const o = overview;
  return {
    mqtt: !o ? { ok: false } : o.mqttError === void 0 ? { ok: true } : { ok: false, why: o.mqttError },
    instances: (o?.instances ?? []).map((i) => ({ base: i.base, externalJs: i.externalJs, version: i.version, problems: i.problems })),
    ...o?.latest ? { latest: { tag: o.latest.tag, version: o.latest.version } } : {},
    blueprints,
    devices: startDevices(snap),
    alerts: snap.ledAlerts.length
  };
}

// src/server/ha.ts
function endpointFromEnv(env) {
  if (env.SUPERVISOR_TOKEN) return { rest: "http://supervisor/core/api", ws: "ws://supervisor/core/websocket", token: env.SUPERVISOR_TOKEN };
  if (env.HA_URL && env.HA_TOKEN) {
    const base = env.HA_URL.replace(/\/+$/, "");
    return { rest: `${base}/api`, ws: `${base.replace(/^http/, "ws")}/api/websocket`, token: env.HA_TOKEN };
  }
  return void 0;
}

// src/server/save.ts
import { createHash as createHash2 } from "node:crypto";
function configHash(config) {
  if (!config) return "none";
  return createHash2("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 16);
}
function slug(name) {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "device";
}
function planSave(o) {
  const base = o.existing?.config.use_blueprint?.input ?? { c4_device: o.device.id };
  const input = writeConfig({ ...o.edited, device: o.device.id }, base, o.catalogue);
  return planWith(
    o,
    input,
    "c4_device",
    "The c4_device blueprint is not in Home Assistant: import it first (Control4 Studio's docs/blueprints.md says how)."
  );
}
function planRemoteSave(o) {
  const base = o.existing?.config.use_blueprint?.input ?? { remote: o.device.id };
  const input = writeRemoteConfig({ ...o.edited, remote: o.device.id }, base, o.rules);
  return planWith(o, input, "c4_remote", "The c4_remote blueprint is not in Home Assistant: install it from Control4 Studio first.");
}
function planWith(o, input, blueprint, missing) {
  if (o.existing) {
    const { config } = o.existing;
    return { id: o.existing.id, created: false, config: { ...config, use_blueprint: { ...config.use_blueprint, input } } };
  }
  if (!o.blueprintPath) throw new Error(missing);
  const stem = `${blueprint}_${slug(o.device.name)}`;
  let id = stem;
  for (let n = 2; o.takenIds.has(id); n++) id = `${stem}_${n}`;
  return { id, created: true, config: { alias: o.device.name, description: "Set up in Control4 Studio.", use_blueprint: { path: o.blueprintPath, input } } };
}
function canonical2(x) {
  if (Array.isArray(x)) return `[${x.map(canonical2).join(",")}]`;
  if (x && typeof x === "object")
    return `{${Object.keys(x).sort().map((k2) => `${JSON.stringify(k2)}:${canonical2(x[k2])}`).join(",")}}`;
  return JSON.stringify(x);
}
function sameInputs(written, readBack) {
  return canonical2(written.use_blueprint?.input ?? {}) === canonical2(readBack?.use_blueprint?.input ?? {});
}

// src/model/c4-device-run.ts
var LED_RUNS = ["led", "led_bri", "boot", "reload"];
var KEEP_ON = "keep_on";
var ON_LEVEL = "on_level";
var MULTI_TAPS = { double: "double", triple: "triple", quad: "quadruple" };
function readRun(variables, passes) {
  const bi = typeof variables.bi === "number" ? variables.bi : -1;
  const run = {
    passes,
    does: "nothing",
    trigger: String(variables.tid ?? ""),
    button: bi >= 0 ? bi + 1 : null,
    targets: Array.isArray(variables.tgt) ? [...variables.tgt] : [],
    variables
  };
  if (!passes) return run;
  if (LED_RUNS.includes(run.trigger)) return { ...run, does: "leds" };
  if (run.trigger === KEEP_ON) return { ...run, does: "keep load on" };
  if (run.trigger === ON_LEVEL) return { ...run, does: "set on-level" };
  const gesture = typeof variables.gesture === "string" && Object.hasOwn(MULTI_TAPS, variables.gesture) ? MULTI_TAPS[variables.gesture] : void 0;
  const says = [];
  if (variables.is_tap === true) says.push("tap");
  if (variables.early === true) says.push("early commit");
  if (variables.hold_candidate === true) says.push("hold");
  if (variables.fan_hold === true) says.push("fan hold");
  if (gesture) says.push(variables.night_tap === true ? "room night" : gesture);
  if (says.length !== 1)
    throw new Error(`c4_device: a run on '${run.trigger}' passes, but its variables say ${says.length ? says.join(" and ") : "nothing to do"}`);
  return { ...run, does: says[0] };
}
var isRecord8 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function stepEntries(steps2) {
  return Object.values(steps2).flat().filter((e) => isRecord8(e)).sort((a, b) => String(a.timestamp ?? "").localeCompare(String(b.timestamp ?? "")));
}
var entityIds = (x) => typeof x === "string" ? [x] : Array.isArray(x) ? x.filter((e) => typeof e === "string") : [];
function actionCall(result) {
  const params = result?.params;
  if (!isRecord8(params) || typeof params.domain !== "string" || typeof params.service !== "string") return void 0;
  const data = isRecord8(params.service_data) ? params.service_data : {};
  const target = isRecord8(params.target) ? params.target : {};
  return { action: `${params.domain}.${params.service}`, entities: [.../* @__PURE__ */ new Set([...entityIds(target.entity_id), ...entityIds(data.entity_id)])], data };
}
function readTrace(trace) {
  const whole3 = isRecord8(trace) ? trace : {};
  const steps2 = isRecord8(whole3.trace) ? whole3.trace : {};
  const triggerKey = Object.keys(steps2).find((k2) => /^trigger(\/\d+)?$/.test(k2));
  if (!triggerKey) throw new Error("c4_device trace: it has no trigger step, so no top-level variables");
  const first = (key) => steps2[key]?.[0];
  const { this: _this, trigger: _trigger, context: _context, ...variables } = first(triggerKey)?.changed_variables ?? {};
  const passes = first("condition/0")?.result?.result === true;
  const entries = stepEntries(steps2);
  const set = (name) => entries.find((e) => e.changed_variables && Object.hasOwn(e.changed_variables, name))?.changed_variables?.[name];
  const calls = set("calls");
  const hears = set("hears");
  const stop = entries.find((e) => typeof e.result?.stop === "string")?.result?.stop;
  const stepError = entries.find((e) => typeof e.error === "string")?.error;
  const error = typeof whole3.error === "string" ? whole3.error : stepError;
  return {
    ...readRun(variables, passes),
    leds: Array.isArray(calls) ? calls : [],
    actions: entries.flatMap((e) => actionCall(e.result) ?? []),
    ...typeof hears === "boolean" ? { hears } : {},
    ...typeof stop === "string" ? { stop } : {},
    ...typeof error === "string" && error ? { error } : {},
    running: whole3.state === "running"
  };
}

// src/model/run-view.ts
var STORED_TRACES = 5;
var DID = {
  nothing: "Nothing",
  tap: "Tap",
  "early commit": "Tap",
  hold: "Hold",
  "fan hold": "Hold",
  double: "Double tap",
  triple: "Triple tap",
  quadruple: "Quadruple tap",
  "room night": "Room Night Mode",
  leds: "LEDs",
  "keep load on": "Load kept on",
  "set on-level": "On level set"
};
var EVENTS = {
  press: "the press itself",
  release: "the release",
  tap: "the tap",
  double: "the double tap",
  triple: "the triple tap",
  quad: "the quadruple tap",
  fast_tap: "the fast tap count",
  fast_double: "the fast double-tap count",
  fast_triple: "the fast triple-tap count",
  fast_quad: "the fast quadruple-tap count",
  known: "the first tap",
  hold: "the hold"
};
var VERBS = {
  turn_on: "Turned on",
  turn_off: "Turned off",
  toggle: "Toggled",
  increase_speed: "Sped up",
  decrease_speed: "Slowed down",
  set_percentage: "Set the speed of",
  apply: "Set the scene on"
};
var isRecord9 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function isLedPublish(data) {
  let payload = data.payload;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return false;
    }
  }
  return isRecord9(payload) && "led_status" in payload;
}
function actOf(call, nameOf) {
  const [domain, service] = call.action.split(".");
  if (call.action === "mqtt.publish") return isLedPublish(call.data) ? void 0 : { what: "Published to", on: [String(call.data.topic ?? "MQTT")] };
  const entities2 = call.action === "scene.apply" && isRecord9(call.data.entities) ? Object.keys(call.data.entities) : call.entities;
  const step = Number(call.data.brightness_step_pct ?? call.data.brightness_step ?? 0);
  const verb = service === "turn_on" && step ? step > 0 ? "Brightened" : "Dimmed" : VERBS[service];
  if (!verb || (domain === "script" || domain === "scene") && service === "turn_on")
    return { what: entities2.length ? `Called ${call.action} on` : `Called ${call.action}`, on: entities2.map(nameOf) };
  return { what: verb, on: entities2.map(nameOf) };
}
function actsOf(run, nameOf) {
  const seen = /* @__PURE__ */ new Set();
  return run.actions.flatMap((c) => {
    const act = actOf(c, nameOf);
    const key = JSON.stringify(act);
    if (!act || seen.has(key)) return [];
    seen.add(key);
    return [act];
  });
}
function whyNotPassed(run) {
  const event = EVENTS[run.trigger];
  if (run.button === null || !event) return "The automation's condition did not pass, so it did nothing.";
  return `The automation's condition did not pass for ${event}: another event of the same press acts, or this button has nothing set for it.`;
}
function whyRunning(run) {
  if (run.does === "early commit") return "Still running: it is waiting for the tap count.";
  if (run.does === "hold" || run.does === "fan hold") return "Still running: the button is held, or it is waiting to see whether it is a hold.";
  return "Still running.";
}
function whyNoAct(run) {
  if (run.stop === "Not a single tap") return "The press was not a single tap, so this run left it to the run for its tap count.";
  if (run.stop) return `It stopped itself: ${run.stop}.`;
  if ((run.does === "hold" || run.does === "fan hold") && run.trigger === "press") return "It waited for a hold, and the button was let go first.";
  if (run.does === "leds") return "It sent no LED change.";
  return "It ran, but called no action.";
}
function ending(how, run, acted) {
  if (!run.passes) return { outcome: "nothing", why: whyNotPassed(run) };
  if (run.error) return { outcome: "stopped", why: `It stopped on an error, so what it called may not have happened: ${run.error}` };
  if (how === "failed_max_runs" || how === "failed_single")
    return { outcome: "stopped", why: "Too many runs of this automation were going at once, so this one did not start." };
  if (how === "cancelled")
    return { outcome: "stopped", why: "It was cut short: Home Assistant restarted, its automations were reloaded, or the automation was turned off." };
  if (run.running) return { outcome: "running", why: whyRunning(run) };
  if (!acted) return { outcome: "nothing", why: whyNoAct(run) };
  if (run.hears === false) return { outcome: "did", why: "This device has no Control4 events entity, so the automation can't hear its buttons." };
  return { outcome: "did" };
}
function runView(summary, trace, nameOf) {
  const started = Date.parse(summary.timestamp.start);
  const base = { id: summary.run_id, at: Number.isNaN(started) ? summary.timestamp.start : new Date(started).toISOString() };
  let run;
  try {
    run = readTrace(trace);
  } catch (e) {
    return {
      ...base,
      button: null,
      kind: "unread",
      did: "A run Studio can't read",
      outcome: "stopped",
      acts: [],
      leds: [],
      passed: false,
      why: `${e.message}. Its trace in Home Assistant has it all.`
    };
  }
  const acts = actsOf(run, nameOf);
  const how = isRecord9(trace) && "script_execution" in trace ? trace.script_execution : summary.script_execution;
  const { outcome, why } = ending(how, run, acts.length > 0 || run.leds.length > 0);
  const did = run.trigger === "boot" ? "LEDs, as Home Assistant started" : run.trigger === "reload" ? "LEDs, as automations reloaded" : DID[run.does];
  return {
    ...base,
    button: run.button,
    kind: run.does,
    did: run.passes ? did : "Nothing",
    outcome,
    acts,
    leds: run.leds,
    passed: run.passes,
    ...why ? { why } : {}
  };
}

// src/server/demo-runs.ts
import { randomUUID } from "node:crypto";
var list2 = (x) => Array.isArray(x) ? x.filter((e) => typeof e === "string") : typeof x === "string" ? [x] : [];
function callsOf2(actions) {
  return (Array.isArray(actions) ? actions : []).flatMap(
    (a) => typeof a?.action === "string" ? [{ action: a.action, entities: list2(a.target?.entity_id), ...a.data ? { data: a.data } : {} }] : []
  );
}
function buttonsOf(inputs) {
  const targetsOf = (n) => list2(inputs[`b${n}_targets`]);
  const room = [...new Set([1, 2, 3, 4, 5, 6].flatMap(targetsOf))];
  return [1, 2, 3, 4, 5, 6].map((n) => {
    const mode = String(inputs[`b${n}_mode`] ?? "toggle");
    const targets = mode === "room_off" || mode === "room_master" ? room : targetsOf(n);
    const custom = callsOf2(inputs[`b${n}_action`]);
    const service = mode === "on" ? "turn_on" : mode === "off" || mode === "room_off" ? "turn_off" : "toggle";
    const tap = custom.length ? custom : targets.length ? [{ action: `homeassistant.${service}`, entities: targets }] : [];
    return {
      n,
      targets,
      hold: inputs[`b${n}_hold`] === true,
      tap,
      double: callsOf2(inputs[`b${n}_double`]),
      on: String(inputs[`b${n}_on`] ?? "Cyan"),
      off: String(inputs[`b${n}_off`] ?? "Off")
    };
  });
}
var iso = (ms) => new Date(ms).toISOString().replace("Z", "+00:00");
function demoTrace(automationId, r) {
  let tick = r.at;
  const step = (path4, more) => ({ path: path4, timestamp: iso(tick++), ...more });
  const trace = {
    "trigger/0": [
      step("trigger/0", {
        changed_variables: {
          // Home Assistant's own two, which the reader leaves out, then the blueprint's
          this: { entity_id: `automation.${automationId}`, state: "on" },
          trigger: { id: r.button === null ? r.tid : "event", platform: r.button === null ? "state" : "event.received" },
          tid: r.tid,
          bi: r.button === null ? -1 : r.button - 1,
          tgt: r.targets ?? [],
          is_tap: false,
          early: false,
          hold_candidate: false,
          fan_hold: false,
          gesture: "",
          night_tap: false,
          ...r.says
        }
      })
    ],
    "condition/0": [step("condition/0", { result: { result: !r.fails, entities: [] } })]
  };
  const branch = `action/0/choose/${r.button === null ? 1 : 0}`;
  if (!r.fails) {
    trace["action/0"] = [step("action/0", { result: { choice: r.button === null ? 1 : 0 } })];
    if (r.leds) trace[`${branch}/sequence/2`] = [step(`${branch}/sequence/2`, { changed_variables: { calls: r.leds } })];
    const calls = [
      ...r.calls ?? [],
      ...(r.leds ?? []).map((led) => ({
        action: "mqtt.publish",
        entities: [],
        data: { topic: "control4/0x000fff0000000001/set", payload: { led_status: led } }
      }))
    ];
    calls.forEach((c, i) => {
      const [domain, service] = c.action.split(".");
      const path4 = `${branch}/sequence/${3 + i}`;
      const failed = r.error && i === calls.length - 1;
      trace[path4] = [
        step(path4, {
          result: {
            params: { domain, service, service_data: c.data ?? {}, target: c.entities.length ? { entity_id: c.entities } : {} },
            running_script: false
          },
          ...failed ? { error: r.error } : {}
        })
      ];
    });
  }
  const summary = {
    last_step: Object.keys(trace).at(-1) ?? null,
    run_id: randomUUID().replace(/-/g, ""),
    state: "stopped",
    script_execution: r.fails ? "failed_conditions" : r.error ? "error" : "finished",
    timestamp: { start: iso(r.at), finish: iso(tick + 40) },
    domain: "automation",
    item_id: automationId,
    trigger: r.button === null ? `state of ${r.targets?.[0] ?? "light.light_1"}` : "state of event.control4_events",
    ...r.error ? { error: r.error } : {}
  };
  return { summary, trace: { ...summary, trace } };
}
var tapRun = (b, at, error) => ({
  at,
  tid: "known",
  button: b.n,
  targets: b.targets,
  says: { early: true },
  calls: b.tap,
  ...error ? { error } : {}
});
var passedBy = (b, at) => ({ at, tid: "fast_tap", button: b.n, targets: b.targets, fails: true });
var doubleRun = (b, at) => ({
  at,
  tid: "fast_double",
  button: b.n,
  targets: b.targets,
  says: { gesture: "double" },
  calls: b.double
});
var holdRun = (b, at) => ({
  at,
  tid: "press",
  button: b.n,
  targets: b.targets,
  says: { hold_candidate: true },
  calls: Array.from({ length: 4 }, () => ({
    action: "light.turn_on",
    entities: b.targets.filter((t) => t.startsWith("light.")),
    data: { brightness_step_pct: 5 }
  }))
});
function ledRun(inputs, buttons, lit, at) {
  const shown = buttons.filter((b) => inputs[`b${b.n}_on`] !== void 0);
  const rest = shown.filter((b) => b !== lit);
  const leds = [
    ...lit ? [{ buttons: String(lit.n), color: lit.on, brightness: Number(inputs.led_on_brightness ?? 75) }] : [],
    ...rest.length ? [{ buttons: rest.map((b) => b.n).join(","), color: rest[0].off, brightness: Number(inputs.led_off_brightness ?? 15) }] : []
  ];
  return { at, tid: "led", button: null, targets: lit?.targets, leds };
}
var MQTT_DOWN = "Error talking to MQTT: The client is not currently connected.";
var holds = (b) => b.hold && b.targets.some((t) => t.startsWith("light."));
function demoRuns(automationId, inputs, now) {
  const buttons = buttonsOf(inputs);
  const taps = buttons.filter((b) => b.tap.length);
  const first = taps[0];
  const second = taps[1] ?? first;
  const other = buttons.find((b) => b.double.length) ?? buttons.find(holds);
  const pressed = now - 2 * 6e4;
  const runs = [
    ...first ? [tapRun(first, now - 14 * 6e4, MQTT_DOWN)] : [],
    ...other ? [other.double.length ? doubleRun(other, now - 9 * 6e4) : holdRun(other, now - 9 * 6e4)] : [],
    ...second ? [tapRun(second, pressed)] : [],
    passedBy(second ?? buttons[0], pressed + 350),
    ledRun(inputs, buttons, second, pressed + 900)
  ];
  return runs.map((r) => demoTrace(automationId, r));
}
function demoPress(automationId, inputs, button, turn, now) {
  const buttons = buttonsOf(inputs);
  const b = buttons[button - 1];
  const made = (...runs) => runs.map((r) => demoTrace(automationId, r));
  if (!b?.tap.length) return made(passedBy(b ?? { ...buttons[0], n: button, targets: [] }, now));
  if (turn % 6 === 5) return made(tapRun(b, now, MQTT_DOWN));
  if (turn % 3 === 2 && b.double.length) return made(doubleRun(b, now));
  if (turn % 3 === 2 && holds(b)) return made(holdRun(b, now));
  return made(tapRun(b, now), passedBy(b, now + 350), ledRun(inputs, buttons, b, now + 900));
}

// src/server/store.ts
function demoStore(make, bundledBlueprint2 = "", bundledRemoteBlueprint = "", bundledAlertBlueprint = "", still) {
  const snap = make();
  const listeners = /* @__PURE__ */ new Set();
  const installed = {
    c4_device: bundledBlueprint2.replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "").replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast"),
    c4_remote: bundledRemoteBlueprint,
    c4_kp_led_notify: bundledAlertBlueprint
  };
  const which = (path4) => remoteBlueprintOf(path4) === "c4_remote" ? "c4_remote" : isLedAlertPath(path4) ? "c4_kp_led_notify" : "c4_device";
  let opened;
  const runs = /* @__PURE__ */ new Map();
  let presses = 0;
  const startOf = (r) => Date.parse(r.summary.timestamp.start);
  const keepRuns = (id, all2) => runs.set(id, all2.sort((x, y) => startOf(x) - startOf(y)).slice(-STORED_TRACES));
  const runsOf = (id, inputs) => {
    if (!runs.has(id)) keepRuns(id, demoRuns(id, inputs, still ?? Date.now()));
    return runs.get(id) ?? [];
  };
  setInterval(() => {
    const d = opened && snap.devices.find((x) => x.id === opened);
    if (!d || !listeners.size || still !== void 0) return;
    const remote = remoteProfileOf(d.model_id);
    if (remote) {
      const keys = remoteKeys(remote);
      const k2 = keys[Math.floor(Math.random() * keys.length)];
      for (const fn of listeners) fn({ kind: "key", device: d.id, button: k2.button ?? k2.key, event: "remote_button_short_press" });
      return;
    }
    const buttons = d.model_id === "C4-4SF120" ? 6 : /^C4-K/.test(d.model_id ?? "") ? 5 : 2;
    const button = 1 + Math.floor(Math.random() * buttons);
    const a = snap.automations.find((x) => x.inputs.c4_device === d.id);
    if (a) keepRuns(a.id, [...runsOf(a.id, a.inputs), ...demoPress(a.id, a.inputs, button, presses++, Date.now())]);
    for (const fn of listeners) fn({ kind: "press", device: d.id, button, event: "initial_switch_press" });
  }, 4e3).unref();
  const all = () => [...snap.automations, ...snap.remoteAutomations, ...snap.ledAlerts];
  return {
    mode: "demo",
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    noteOpened(id) {
      opened = id;
    },
    pressed(device, button, event) {
      for (const fn of listeners) fn({ kind: "press", device, button, event });
    },
    // what a newer control4-z2m does for a house: the Control4 devices on that instance without their events entity get it
    control4Updated(base) {
      let gained = false;
      for (const d of snap.devices) {
        const ieee = ieeeOf(d);
        if (!ieee || snap.z2m[ieee]?.base !== base || !(profileOf(d.model_id) || remoteProfileOf(d.model_id))) continue;
        const unique_id = `${ieee}_control4_event`;
        if (snap.entities.some((e) => e.unique_id === unique_id)) continue;
        const name = d.name_by_user || d.name || "";
        const entity_id = `event.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_control4_events`;
        snap.entities.push({ entity_id, device_id: d.id, unique_id, platform: "mqtt", disabled_by: null });
        snap.states[entity_id] = { state: "unknown", attributes: { friendly_name: `${name} Control4 events` } };
        gained = true;
      }
      if (gained) for (const fn of listeners) fn({ kind: "inventory" });
    },
    // The older remote blueprints aren't the demo's to show: their defaults come from Studio's own copies.
    installedBlueprint: async (path4) => remoteBlueprintOf(path4) && which(path4) !== "c4_remote" ? void 0 : installed[which(path4)],
    async installBlueprint(path4, yaml) {
      installed[which(path4)] = yaml;
    },
    async turnOffAutomation(entityId) {
      const a = all().find((x) => x.entity_id === entityId) ?? snap.others.find((x) => x.entityId === entityId);
      if (!a) throw new Error(`No automation ${entityId}.`);
      a.enabled = false;
      if (snap.states[entityId]) snap.states[entityId] = { ...snap.states[entityId], state: "off" };
      for (const fn of listeners) fn({ kind: "inventory" });
    },
    async setDeviceOptions(ieee, options) {
      snap.z2m[ieee] = { base: snap.z2m[ieee]?.base ?? "zigbee2mqtt", options: { ...snap.z2m[ieee]?.options, ...options } };
      for (const fn of listeners) fn({ kind: "inventory" });
    },
    // as a device does: the call is taken at once, and the new state follows a moment later
    async setSetting(entity, value) {
      const s = snap.states[entity];
      if (!s || !settingService(entity, value)) throw new Error(`Home Assistant can't set ${entity} to ${JSON.stringify(value)}.`);
      const state = typeof value === "boolean" ? value ? "on" : "off" : String(value);
      setTimeout(() => {
        snap.states[entity] = { ...snap.states[entity], state };
        const list3 = control4OwnLoads(snap).has(entity);
        for (const fn of listeners) fn({ kind: "states", states: { [entity]: { state } }, list: list3 });
      }, 150).unref();
    },
    snapshot: async () => structuredClone(snap),
    async runs(id) {
      const a = snap.automations.find((x) => x.id === id);
      return a ? structuredClone(runsOf(a.id, a.inputs)) : [];
    },
    async storedConfig(id) {
      const a = all().find((x) => x.id === id);
      return a ? structuredClone({ id: a.id, alias: a.alias, description: "", use_blueprint: { path: a.path, input: a.inputs } }) : void 0;
    },
    async save(id, config) {
      const input = structuredClone(config.use_blueprint?.input ?? {});
      const a = all().find((x) => x.id === id);
      if (a) {
        a.inputs = input;
        a.alias = config.alias ?? a.alias;
        return;
      }
      const entity = `automation.${id}`;
      const path4 = config.use_blueprint?.path ?? "control4/c4_device.yaml";
      const made = { id, entity_id: entity, alias: config.alias ?? id, enabled: true, path: path4, inputs: input };
      const blueprint = remoteBlueprintOf(path4);
      if (blueprint) snap.remoteAutomations.push({ ...made, blueprint });
      else if (isLedAlertPath(path4)) snap.ledAlerts.push(made);
      else snap.automations.push(made);
      snap.automationIds.push(id);
      snap.states[entity] = { state: "on", attributes: { friendly_name: config.alias, id } };
    },
    async deleteAutomation(id) {
      const a = all().find((x) => x.id === id);
      if (!a) throw new Error(`No automation ${id}.`);
      snap.automations = snap.automations.filter((x) => x.id !== id);
      snap.remoteAutomations = snap.remoteAutomations.filter((x) => x.id !== id);
      snap.ledAlerts = snap.ledAlerts.filter((x) => x.id !== id);
      snap.automationIds = snap.automationIds.filter((x) => x !== id);
      if (a.entity_id) delete snap.states[a.entity_id];
    },
    blueprintPath: async (_snap, blueprint = "c4_device") => `control4/${blueprint}.yaml`
  };
}
var isRecord10 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function validRequest(body) {
  const b = body;
  return !!b && typeof b.baseHash === "string" && !!b.config && Array.isArray(b.config.buttons) && b.config.buttons.length === 6 && typeof b.config.settings === "object" && Array.isArray(b.config.roomExtra) && (b.turnOff === void 0 || Array.isArray(b.turnOff) && b.turnOff.every((e) => typeof e === "string"));
}
function validRemoteRequest(body) {
  if (!isRecord10(body) || typeof body.baseHash !== "string" || !isRecord10(body.config)) return false;
  if (body.turnOff !== void 0 && !(Array.isArray(body.turnOff) && body.turnOff.every((id) => typeof id === "string"))) return false;
  const { keys, menus, settings } = body.config;
  const action = (a) => isRecord10(a) && (a.kind === "none" || a.kind === "yaml");
  return isRecord10(settings) && isRecord10(keys) && Object.values(keys).every((k2) => isRecord10(k2) && typeof k2.command === "string" && action(k2.action)) && Array.isArray(menus) && menus.every(
    (m) => isRecord10(m) && typeof m.key === "string" && typeof m.kind === "string" && Array.isArray(m.items) && m.items.every((i) => isRecord10(i) && typeof i.label === "string" && action(i.action)) && Array.isArray(m.entities) && Array.isArray(m.areas)
  );
}
async function saveSetUp(store2, o, backups2) {
  const current = o.existingId ? await store2.storedConfig(o.existingId) : void 0;
  if (configHash(current) !== o.baseHash)
    return {
      ok: false,
      status: 409,
      error: current ? `This ${o.what}'s automation changed in Home Assistant since you opened it. Reload to see the new version (your edits here are dropped).` : `This ${o.what}'s automation was removed in Home Assistant since you opened it. Reload to start again.`
    };
  let plan2;
  try {
    plan2 = await o.plan(current);
  } catch (e) {
    return { ok: false, status: 400, error: e.message };
  }
  try {
    await replacing({
      backups: backups2,
      id: o.existingId ?? plan2.id,
      keep: () => o.existingId && current ? backups2.write(o.existingId, current) : void 0,
      write: () => store2.save(plan2.id, plan2.config),
      unchanged: async () => configHash(await store2.storedConfig(plan2.id)) === o.baseHash
    });
  } catch (e) {
    return { ok: false, status: e instanceof BackupError ? 500 : 502, error: e.message };
  }
  const readBack = await store2.storedConfig(plan2.id);
  if (!sameInputs(plan2.config, readBack))
    return { ok: false, status: 502, error: "Home Assistant stored something other than what was saved. Reload and check." };
  return { ok: true, id: plan2.id, created: plan2.created, baseHash: configHash(readBack) };
}
async function saveDevice(store2, catalogue2, deviceId, body, backups2 = noBackups) {
  if (!validRequest(body)) return { ok: false, status: 400, error: "The editor sent a set-up this server can't read." };
  const snap = await store2.snapshot();
  const device = listDevices(snap).find((d) => d.id === deviceId);
  if (!device) return { ok: false, status: 404, error: "No such Control4 device." };
  const existingId = device.automation?.id;
  const on = new Set(snap.others.filter((a) => a.enabled).map((a) => a.entityId));
  const turnOff = (body.turnOff ?? []).filter((e) => on.has(e));
  if (turnOff.length) {
    const replaces = new Set(deviceDetail(snap, deviceId, catalogue2)?.move?.replaces.map((a) => a.entityId) ?? []);
    if (turnOff.some((e) => !replaces.has(e)))
      return { ok: false, status: 400, error: "Only the automations this device's move replaces can be turned off." };
    if (!store2.turnOffAutomation) return { ok: false, status: 400, error: "This server can't turn automations off." };
  }
  const saved = await saveSetUp(
    store2,
    {
      existingId,
      baseHash: body.baseHash,
      what: "device",
      plan: async (current) => planSave({
        device: { id: device.id, name: device.name },
        existing: existingId && current ? { id: existingId, config: current } : void 0,
        edited: body.config,
        catalogue: catalogue2,
        blueprintPath: await store2.blueprintPath(snap),
        takenIds: new Set(snap.automationIds)
      })
    },
    backups2
  );
  return saved.ok && turnOff.length ? {
    ...saved,
    ...await turnAllOff(
      store2,
      turnOff.map((e) => ({ key: e, entityId: e }))
    )
  } : saved;
}
async function turnAllOff(store2, automations) {
  const turnedOff = [];
  const stillOn = [];
  for (const a of automations) {
    try {
      await store2.turnOffAutomation?.(a.entityId);
      turnedOff.push(a.key);
    } catch (err) {
      stillOn.push({ id: a.key, error: err.message });
    }
  }
  return { turnedOff, stillOn };
}
async function saveRemote(store2, rules, remoteId, body, backups2 = noBackups) {
  if (!validRemoteRequest(body)) return { ok: false, status: 400, error: "The editor sent a set-up this server can't read." };
  const snap = await store2.snapshot();
  const remote = listRemotes(snap).find((r) => r.id === remoteId);
  if (!remote) return { ok: false, status: 404, error: "No such Control4 remote." };
  const older = new Map(remote.older.map((a) => [a.id, a]));
  const turnOff = body.turnOff ?? [];
  if (turnOff.some((id) => !older.get(id)?.entityId)) return { ok: false, status: 400, error: "Only this remote's own older automations can be turned off." };
  if (turnOff.length && !store2.turnOffAutomation) return { ok: false, status: 400, error: "This server can't turn automations off." };
  const existingId = remote.automation?.id;
  const saved = await saveSetUp(
    store2,
    {
      existingId,
      baseHash: body.baseHash,
      what: "remote",
      plan: async (current) => planRemoteSave({
        device: { id: remote.id, name: remote.name },
        existing: existingId && current ? { id: existingId, config: current } : void 0,
        edited: body.config,
        rules,
        blueprintPath: await store2.blueprintPath(snap, "c4_remote"),
        takenIds: new Set(snap.automationIds)
      })
    },
    backups2
  );
  if (!saved.ok || !turnOff.length) return saved;
  return {
    ...saved,
    ...await turnAllOff(
      store2,
      turnOff.map((id) => ({ key: id, entityId: older.get(id)?.entityId }))
    )
  };
}
var SETTLE_MS = 5e3;
function valueProblem(s, value) {
  if (s.kind === "switch") return typeof value === "boolean" ? void 0 : `${s.name} is on or off.`;
  if (s.kind === "select")
    return typeof value === "string" && (s.options ?? []).includes(value) ? void 0 : `${JSON.stringify(value)} is not one of ${s.name}'s options.`;
  if (typeof value !== "number" || !Number.isFinite(value)) return `${s.name} is a number.`;
  if (s.min !== void 0 && value < s.min || s.max !== void 0 && value > s.max)
    return `${s.name} takes ${s.min ?? "any"} to ${s.max ?? "any"}${s.unit ? ` ${s.unit}` : ""}.`;
  return void 0;
}
async function setDeviceSetting(store2, catalogue2, deviceId, body, settleMs = SETTLE_MS) {
  const b = isRecord10(body) ? body : {};
  const value = b.value;
  if (typeof b.entity !== "string" || !(typeof value === "boolean" || typeof value === "number" || typeof value === "string"))
    return { ok: false, status: 400, error: "The page sent a setting this server can't read." };
  if (!store2.setSetting) return { ok: false, status: 501, error: "This server can't set a device's settings." };
  const device = deviceDetail(await store2.snapshot(), deviceId, catalogue2);
  if (!device) return { ok: false, status: 404, error: "No such Control4 device." };
  const setting = device.settings.find((s) => s.entity === b.entity);
  if (!setting) return { ok: false, status: 404, error: "That is not one of this device's settings." };
  if (setting.setBy) return { ok: false, status: 409, error: setting.setBy };
  const problem = valueProblem(setting, value);
  if (problem) return { ok: false, status: 400, error: problem };
  let timer;
  let off = () => {
  };
  const reported = new Promise((resolve) => {
    if (!store2.subscribe) return resolve(null);
    timer = setTimeout(() => resolve(null), settleMs);
    off = store2.subscribe((e) => {
      const s = e.kind === "states" ? e.states[setting.entity] : void 0;
      if (s && isSetTo(setting.kind, value, s.state)) resolve(s.state);
    });
  });
  const stop = () => {
    clearTimeout(timer);
    off();
  };
  try {
    await store2.setSetting(setting.entity, value);
  } catch (e) {
    stop();
    return { ok: false, status: 502, error: `Home Assistant didn't set ${setting.name}: ${e.message}` };
  }
  const state = isSetTo(setting.kind, value, setting.state) ? setting.state : await reported;
  stop();
  if (state !== null) return { ok: true, entity: setting.entity, state, confirmed: true };
  const now = (await store2.snapshot()).states[setting.entity]?.state ?? null;
  return { ok: true, entity: setting.entity, state: now, confirmed: isSetTo(setting.kind, value, now) };
}

// src/server/led-alerts.ts
var devicesOf = (a, catalogue2) => readAlert(a.inputs, catalogue2).devices;
function alertsOf(snap, deviceId, catalogue2) {
  const names2 = new Map(listDevices(snap).map((d) => [d.id, d.name]));
  return snap.ledAlerts.filter((a) => devicesOf(a, catalogue2).includes(deviceId)).map((a) => {
    const alert = readAlert(a.inputs, catalogue2);
    const reads = [...alert.watch, ...alert.mute, ...alert.night ? [alert.night] : []];
    return {
      id: a.id,
      entityId: a.entity_id,
      alias: a.alias,
      enabled: a.enabled,
      alert,
      alsoOn: alert.devices.filter((d) => d !== deviceId).map((d) => ({ id: d, name: names2.get(d) ?? "A device Studio doesn't list" })),
      // whether it shows now: the device's drawing shows it (src/model/alert-preview.ts)
      states: Object.fromEntries(reads.flatMap((e) => snap.states[e] ? [[e, snap.states[e].state]] : []))
    };
  }).sort((x, y) => x.alias.localeCompare(y.alias));
}
var isRecord11 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var strings = (x) => Array.isArray(x) && x.every((s) => typeof s === "string");
function validAlert(a) {
  if (!isRecord11(a)) return false;
  const texts = ["state", "buttons", "effect", "color", "night"].every((k2) => typeof a[k2] === "string");
  const numbers = ["speed", "count", "leadIn", "duration", "brightness", "nightBrightness", "priority"].every(
    (k2) => typeof a[k2] === "number" && Number.isFinite(a[k2])
  );
  return texts && numbers && strings(a.devices) && strings(a.watch) && strings(a.mute) && (a.hold === "until_clear" || a.hold === "cycles");
}
function validRequest2(body) {
  return isRecord11(body) && typeof body.baseHash === "string" && typeof body.alias === "string" && (body.id === void 0 || typeof body.id === "string") && validAlert(body.alert);
}
var ledDevices = (snap) => new Map(listDevices(snap).flatMap((d) => profileOf(d.model)?.leds ? [[d.id, d]] : []));
function planAlertSave(o) {
  const alias = o.alias.trim();
  if (o.existing) {
    const { config } = o.existing;
    const input = writeAlert(o.alert, config.use_blueprint?.input ?? {}, o.catalogue);
    return { id: o.existing.id, created: false, config: { ...config, ...alias ? { alias } : {}, use_blueprint: { ...config.use_blueprint, input } } };
  }
  if (!o.blueprintPath) throw new Error("Home Assistant doesn't have the c4_kp_led_notify blueprint: install Studio's copy from this page first.");
  if (!alias) throw new Error("Give the alert a name.");
  const stem = `c4_led_alert_${slug(alias)}`;
  let id = stem;
  for (let n = 2; o.takenIds.has(id); n++) id = `${stem}_${n}`;
  return {
    id,
    created: true,
    config: {
      alias,
      description: "An LED alert, set up in Control4 Studio.",
      use_blueprint: { path: o.blueprintPath, input: writeAlert(o.alert, {}, o.catalogue) }
    }
  };
}
async function saveAlert(store2, catalogue2, deviceId, body, backups2 = noBackups) {
  if (!validRequest2(body)) return { ok: false, status: 400, error: "The editor sent an alert this server can't read." };
  const snap = await store2.snapshot();
  const leds = ledDevices(snap);
  if (!leds.has(deviceId)) return { ok: false, status: 404, error: "No such Control4 device with LEDs." };
  const existing = body.id === void 0 ? void 0 : snap.ledAlerts.find((a) => a.id === body.id);
  if (body.id !== void 0 && (!existing || !devicesOf(existing, catalogue2).includes(deviceId)))
    return { ok: false, status: 404, error: "No such LED alert on this device. Reload to see its alerts." };
  const had = new Set(existing ? devicesOf(existing, catalogue2) : []);
  if (body.alert.devices.some((d) => !leds.has(d) && !had.has(d)))
    return { ok: false, status: 400, error: "An alert shows only on Control4 devices with LEDs." };
  const problems = alertProblems(body.alert);
  if (problems.length) return { ok: false, status: 400, error: problems.join(" ") };
  return saveSetUp(
    store2,
    {
      existingId: existing?.id,
      baseHash: body.baseHash,
      what: "LED alert",
      plan: async (current) => planAlertSave({
        existing: existing && current ? { id: existing.id, config: current } : void 0,
        alias: body.alias,
        alert: body.alert,
        catalogue: catalogue2,
        blueprintPath: await store2.blueprintPath(snap, ALERT_BLUEPRINT),
        takenIds: new Set(snap.automationIds)
      })
    },
    backups2
  );
}
async function removeAlert(store2, catalogue2, deviceId, alertId, body, backups2 = noBackups) {
  if (!isRecord11(body) || typeof body.baseHash !== "string") return { ok: false, status: 400, error: "The page sent a request this server can't read." };
  const snap = await store2.snapshot();
  const a = snap.ledAlerts.find((x) => x.id === alertId);
  if (!a || !devicesOf(a, catalogue2).includes(deviceId))
    return { ok: false, status: 404, error: "No such LED alert on this device. Reload to see its alerts." };
  const alert = readAlert(a.inputs, catalogue2);
  const others = alert.devices.filter((d) => d !== deviceId);
  if (others.length)
    return saveSetUp(
      store2,
      {
        existingId: a.id,
        baseHash: body.baseHash,
        what: "LED alert",
        plan: async (current2) => {
          if (!current2) throw new Error("This LED alert's automation was removed in Home Assistant.");
          return planAlertSave({
            existing: { id: a.id, config: current2 },
            alias: "",
            alert: { ...readAlert(current2.use_blueprint?.input ?? {}, catalogue2), devices: others },
            catalogue: catalogue2,
            blueprintPath: void 0,
            takenIds: /* @__PURE__ */ new Set()
          });
        }
      },
      backups2
    );
  if (!store2.deleteAutomation) return { ok: false, status: 400, error: "This server can't delete automations." };
  const current = await store2.storedConfig(a.id);
  if (configHash(current) !== body.baseHash)
    return {
      ok: false,
      status: 409,
      error: "This LED alert's automation changed in Home Assistant since you opened it. Reload to see the new version."
    };
  const remove = store2.deleteAutomation.bind(store2);
  try {
    await replacing({
      backups: backups2,
      id: a.id,
      keep: () => current ? backups2.write(a.id, current) : void 0,
      write: () => remove(a.id),
      unchanged: async () => configHash(await store2.storedConfig(a.id)) === body.baseHash
    });
  } catch (e) {
    return { ok: false, status: e instanceof BackupError ? 500 : 502, error: e.message };
  }
  return { ok: true, id: a.id, created: false, baseHash: "none", deleted: true };
}

// src/server/live.ts
var PUSHED = /^(light|switch|fan|input_boolean|media_player|humidifier|siren|remote|cover|lock|climate|binary_sensor|select|number|scene|script)\./;
var READY_TIMEOUT = 2e4;
var REST_TIMEOUT = 3e4;
var PING_EVERY = 3e4;
var MAX_RUNS = 25;
var PUSH_EVERY = 250;
var HEALTH_AFTER = 500;
var defaultDeps = {
  connect: (url) => new WebSocket(url),
  fetch: (...a) => fetch(...a),
  log: (line) => console.log(line),
  warn: logWarning
};
function liveStore(ep, deps = defaultDeps) {
  let snap = {
    devices: [],
    areas: [],
    entities: [],
    states: {},
    automations: [],
    remoteAutomations: [],
    ledAlerts: [],
    automationIds: [],
    others: [],
    z2m: {}
  };
  const warn = deps.warn ?? deps.log;
  let haVersion;
  let blueprintPaths = [];
  let remotePaths = [];
  let alertPaths = [];
  let held = /* @__PURE__ */ new Map();
  let referenced = /* @__PURE__ */ new Set();
  let alertReads = /* @__PURE__ */ new Set();
  let ws;
  let nextId = 1;
  let closed = false;
  let backoff = 1e3;
  const pending = /* @__PURE__ */ new Map();
  const subscriptions = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  let readyGate = gate();
  let reloadWaiters = [];
  let queued = {};
  let pushTimer;
  const emit = (e) => {
    for (const fn of listeners) fn(e);
  };
  const queueState = (entity, s) => {
    queued[entity] = s ? { state: s.state, ...typeof s.attributes?.brightness === "number" ? { brightness: s.attributes.brightness } : {} } : null;
    pushTimer ??= setTimeout(() => {
      pushTimer = void 0;
      const states = queued;
      queued = {};
      const own = control4OwnLoads(snap);
      emit({ kind: "states", states, list: Object.keys(states).some((e) => referenced.has(e) || own.has(e)) });
    }, PUSH_EVERY);
  };
  let healthTold = "";
  let healthTimer;
  const checkHealthSoon = () => {
    healthTimer ??= setTimeout(() => {
      healthTimer = void 0;
      const now = healthMarks(snap);
      if (now === healthTold) return;
      healthTold = now;
      emit({ kind: "inventory" });
    }, HEALTH_AFTER);
  };
  const command = (msg) => new Promise((resolve, reject) => {
    if (!ws) return reject(new Error("not connected to Home Assistant"));
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ ...msg, id }));
  });
  const subscribe = async (eventType, fn) => {
    const id = nextId;
    subscriptions.set(id, fn);
    await command({ type: "subscribe_events", event_type: eventType }).catch((e) => {
      subscriptions.delete(id);
      throw e;
    });
  };
  const rest = async (path4, init) => deps.fetch(`${ep.rest}${path4}`, {
    signal: AbortSignal.timeout(REST_TIMEOUT),
    ...init,
    headers: { Authorization: `Bearer ${ep.token}`, "Content-Type": "application/json", ...init?.headers }
  });
  async function readOthers(skip, madeFrom) {
    const entities2 = Object.keys(snap.states).filter((e) => e.startsWith("automation.") && !skip.has(e));
    const read2 = await Promise.all(
      entities2.map(async (entity) => {
        const res = await command({ type: "automation/config", entity_id: entity }).catch(() => void 0);
        if (!res?.config || typeof res.config !== "object") return void 0;
        const config = res.config;
        const s = snap.states[entity];
        const blueprintPath = madeFrom.get(entity);
        return {
          id: config.id === void 0 || config.id === null ? null : String(config.id),
          entityId: entity,
          alias: typeof config.alias === "string" ? config.alias : String(s?.attributes?.friendly_name ?? entity),
          enabled: s?.state === "on",
          config,
          ...blueprintPath ? { blueprintPath } : {}
        };
      })
    );
    return read2.filter((a) => a !== void 0).sort((a, b) => a.entityId.localeCompare(b.entityId));
  }
  const studios2 = (path4) => isC4DevicePath(path4) || !!remoteBlueprintOf(path4) || isLedAlertPath(path4);
  async function readAutomations() {
    const list3 = await command({ type: "blueprint/list", domain: "automation" });
    const paths = Object.keys(list3 ?? {});
    blueprintPaths = paths.filter(isC4DevicePath);
    remotePaths = paths.filter((p) => remoteBlueprintOf(p) === "c4_remote");
    alertPaths = paths.filter(isLedAlertPath);
    const entities2 = /* @__PURE__ */ new Set();
    const madeFrom = /* @__PURE__ */ new Map();
    for (const path4 of paths) {
      const related = await command({ type: "search/related", item_type: "automation_blueprint", item_id: path4 });
      for (const e of related?.automation ?? []) {
        madeFrom.set(e, path4);
        if (studios2(path4)) entities2.add(e);
      }
    }
    const automations = [];
    const remotes = [];
    const alerts = [];
    const configs = /* @__PURE__ */ new Map();
    await Promise.all(
      [...entities2].map(async (entity) => {
        const id = snap.states[entity]?.attributes?.id;
        if (typeof id !== "string") return;
        const res = await rest(`/config/automation/config/${encodeURIComponent(id)}`);
        if (!res.ok && res.status !== 404) warn(`Control4 Studio: reading automation ${id} failed: HTTP ${res.status}`);
        const config = res.ok ? await res.json() : res.status === 404 ? void 0 : held.get(id);
        if (!config) return;
        const path4 = config.use_blueprint?.path;
        const blueprint = path4 ? remoteBlueprintOf(path4) : void 0;
        if (!path4 || !studios2(path4)) return;
        configs.set(id, config);
        const a = {
          id,
          entity_id: entity,
          alias: config.alias ?? String(snap.states[entity]?.attributes?.friendly_name ?? entity),
          enabled: snap.states[entity]?.state === "on",
          path: path4,
          inputs: config.use_blueprint?.input ?? {}
        };
        if (blueprint) remotes.push({ ...a, blueprint });
        else if (isLedAlertPath(path4)) alerts.push(a);
        else automations.push(a);
      })
    );
    held = configs;
    const named = (list4) => list4.flatMap((a) => JSON.stringify(a.inputs).match(/\b[a-z_]+\.[a-z0-9_]+\b/g) ?? []);
    alertReads = new Set(named(alerts));
    referenced = /* @__PURE__ */ new Set([...named([...automations, ...remotes]), ...alertReads]);
    const byId = (a, b) => a.id.localeCompare(b.id);
    const others = await readOthers(new Set([...automations, ...remotes, ...alerts].map((a) => a.entity_id)), madeFrom);
    const isOn4 = (entity) => !!entity && snap.states[entity]?.state === "on";
    for (const a of [...automations, ...remotes, ...alerts]) a.enabled = isOn4(a.entity_id);
    for (const a of others) a.enabled = isOn4(a.entityId);
    snap = { ...snap, automations: automations.sort(byId), remoteAutomations: remotes.sort(byId), ledAlerts: alerts.sort(byId), others };
    emit({ kind: "inventory" });
  }
  const rereadAutomations = oneAtATime(readAutomations);
  const automationIdsOf = (states) => Object.entries(states).flatMap(([e, s]) => e.startsWith("automation.") && typeof s.attributes?.id === "string" ? [s.attributes.id] : []);
  async function readEverything() {
    const [devices, areas, entities2, states] = await Promise.all([
      command({ type: "config/device_registry/list" }),
      command({ type: "config/area_registry/list" }),
      command({ type: "config/entity_registry/list" }),
      command({ type: "get_states" })
    ]);
    const byId = {};
    for (const s of states) byId[s.entity_id] = { state: s.state, attributes: s.attributes };
    snap = { ...snap, devices, areas, entities: entities2, states: byId, automationIds: automationIdsOf(byId) };
    healthTold = healthMarks(snap);
    await rereadAutomations();
  }
  const registryReads = {
    device_registry_updated: { type: "config/device_registry/list", key: "devices" },
    area_registry_updated: { type: "config/area_registry/list", key: "areas" },
    entity_registry_updated: { type: "config/entity_registry/list", key: "entities" }
  };
  function onEvent(entity, s) {
    const reg = snap.entities.find((e) => e.entity_id === entity);
    if (!reg?.device_id || !String(reg.unique_id).endsWith("_control4_event")) return;
    const event = String(s.attributes?.event_type ?? "");
    if (remoteProfileOf(snap.devices.find((d) => d.id === reg.device_id)?.model_id)) {
      const key = s.attributes?.button;
      if (event === "remote_button_short_press" && typeof key === "string" && key) emit({ kind: "key", device: reg.device_id, button: key, event });
      return;
    }
    const button = buttonOfEvent(s.attributes?.button);
    if (button > 0 && !event.startsWith("led_")) emit({ kind: "press", device: reg.device_id, button, event });
  }
  function onBridgeInfo(topic, payload) {
    let info;
    try {
      info = JSON.parse(payload);
    } catch {
      return;
    }
    const base = topic.slice(0, -"/bridge/info".length);
    const z2m2 = { ...snap.z2m };
    for (const [ieee, options] of Object.entries(info?.config?.devices ?? {})) z2m2[ieee.toLowerCase()] = { base, options: options ?? {} };
    snap = { ...snap, z2m: z2m2 };
    emit({ kind: "inventory" });
  }
  const mqttSubscribe = async (topic, fn) => {
    const id = nextId;
    subscriptions.set(id, (ev) => {
      const m = ev;
      if (typeof m.topic === "string") fn(m.topic, String(m.payload ?? ""));
    });
    await command({ type: "mqtt/subscribe", topic }).catch((e) => {
      subscriptions.delete(id);
      throw e;
    });
    return id;
  };
  const mqttWatches = /* @__PURE__ */ new Set();
  const mqtt = {
    async subscribe(topic, fn) {
      const w = { topic, fn };
      mqttWatches.add(w);
      try {
        await ready();
        if (w.id === void 0) w.id = await mqttSubscribe(topic, fn);
      } catch (e) {
        mqttWatches.delete(w);
        throw e;
      }
      return () => {
        mqttWatches.delete(w);
        if (w.id === void 0) return;
        subscriptions.delete(w.id);
        command({ type: "unsubscribe_events", subscription: w.id }).catch(() => {
        });
      };
    },
    async publish(topic, payload) {
      await ready();
      await command({ type: "call_service", domain: "mqtt", service: "publish", service_data: { topic, payload, qos: 1, retain: false } });
    }
  };
  async function onConnected() {
    for (const w of mqttWatches) w.id = await mqttSubscribe(w.topic, w.fn).catch(() => void 0);
    await Promise.all(["+/bridge/info", "+/+/bridge/info"].map((topic) => mqttSubscribe(topic, onBridgeInfo))).catch(
      (e) => warn(`Control4 Studio: no Zigbee2MQTT options: ${e.message}`)
    );
    await subscribe("state_changed", ({ data }) => {
      const entity = String(data.entity_id);
      const next = data.new_state ?? null;
      const before = snap.states[entity];
      if (next) snap.states[entity] = { state: next.state, attributes: next.attributes };
      else delete snap.states[entity];
      if (PUSHED.test(entity) || alertReads.has(entity)) queueState(entity, next);
      if (mayChangeHealth(before, next)) checkHealthSoon();
      if (entity.startsWith("event.") && next && next.state !== before?.state) onEvent(entity, next);
      if (!entity.startsWith("automation.")) return;
      if (!before !== !next) {
        snap.automationIds = automationIdsOf(snap.states);
        rereadAutomations().catch(() => {
        });
        return;
      }
      const c4 = [...snap.automations, ...snap.remoteAutomations, ...snap.ledAlerts].find((a) => a.entity_id === entity);
      if (c4 && before?.state !== next?.state) {
        c4.enabled = next?.state === "on";
        emit({ kind: "inventory" });
      }
      const other = snap.others.find((a) => a.entityId === entity);
      if (other && before?.state !== next?.state) {
        other.enabled = next?.state === "on";
        emit({ kind: "inventory" });
      }
    });
    await subscribe("automation_reloaded", () => {
      const waiters = reloadWaiters;
      reloadWaiters = [];
      rereadAutomations().then(
        () => {
          for (const w of waiters) w();
        },
        (e) => warn(`Control4 Studio: reading the c4_device automations failed: ${e.message}`)
      );
    });
    for (const [eventType, r] of Object.entries(registryReads))
      await subscribe(eventType, () => {
        clearTimeout(r.timer);
        r.timer = setTimeout(() => {
          command({ type: r.type }).then(
            (list3) => {
              snap = { ...snap, [r.key]: list3 };
              emit({ kind: "inventory" });
            },
            () => {
            }
          );
        }, 1e3);
      });
    await readEverything();
  }
  function connect() {
    if (closed) return;
    const socket = deps.connect(ep.ws);
    ws = socket;
    let heard = true;
    let authed = false;
    const pings = setInterval(() => {
      if (!heard) {
        warn("Control4 Studio: Home Assistant stopped answering");
        dropped();
        socket.close();
        return;
      }
      heard = false;
      if (authed) command({ type: "ping" }).catch(() => {
      });
    }, PING_EVERY);
    const onMessage = (data) => {
      const msg = JSON.parse(String(data));
      if (typeof msg.ha_version === "string") haVersion = msg.ha_version;
      if (msg.type === "auth_required") socket.send(JSON.stringify({ type: "auth", access_token: ep.token }));
      else if (msg.type === "auth_invalid") {
        warn("Control4 Studio: Home Assistant refused the token");
        socket.close();
      } else if (msg.type === "auth_ok") {
        authed = true;
        onConnected().then(
          () => {
            backoff = 1e3;
            deps.log(
              `Control4 Studio: live: ${snap.automations.length} c4_device automations, ${snap.remoteAutomations.length} remote automations, ${snap.ledAlerts.length} LED alerts, ${snap.others.length} other automations, ${Object.keys(snap.states).length} entities`
            );
            readyGate.open();
          },
          (e) => {
            warn(`Control4 Studio: reading Home Assistant failed: ${e.message}`);
            socket.close();
          }
        );
      } else if (msg.type === "result" && msg.id !== void 0) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.success) p?.resolve(msg.result);
        else p?.reject(new Error(msg.error?.message ?? "Home Assistant refused a command"));
      } else if (msg.type === "pong" && msg.id !== void 0) {
        pending.get(msg.id)?.resolve(void 0);
        pending.delete(msg.id);
      } else if (msg.type === "event" && msg.id !== void 0 && msg.event) subscriptions.get(msg.id)?.(msg.event);
    };
    socket.onmessage = (ev) => {
      heard = true;
      try {
        onMessage(ev.data);
      } catch (e) {
        warn(`Control4 Studio: a message from Home Assistant couldn't be read: ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    socket.onerror = () => {
    };
    const dropped = () => {
      clearInterval(pings);
      if (ws !== socket) return;
      ws = void 0;
      for (const p of pending.values()) p.reject(new Error("the connection to Home Assistant dropped"));
      pending.clear();
      subscriptions.clear();
      for (const w of mqttWatches) w.id = void 0;
      if (readyGate.isOpen) readyGate = gate();
      if (closed) return;
      warn(`Control4 Studio: connection to Home Assistant lost; trying again in ${backoff / 1e3} s`);
      setTimeout(connect, backoff);
      backoff = Math.min(backoff * 2, 3e4);
    };
    socket.onclose = dropped;
  }
  connect();
  const ready = () => readyGate.wait(READY_TIMEOUT);
  async function afterReload(write, failed) {
    const reloaded = new Promise((resolve) => {
      reloadWaiters.push(resolve);
      setTimeout(resolve, 5e3);
    });
    const res = await write;
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`Home Assistant ${failed}: ${body.message ?? `HTTP ${res.status}`}`);
    }
    await reloaded;
  }
  return {
    mode: "live",
    haVersion: () => haVersion,
    async snapshot() {
      await ready();
      return snap;
    },
    heldConfig: (id) => held.get(id),
    async storedConfig(id) {
      const res = await rest(`/config/automation/config/${encodeURIComponent(id)}`);
      if (res.status === 404) return void 0;
      if (!res.ok) throw new Error(`reading automation ${id}: HTTP ${res.status}`);
      return await res.json();
    },
    async save(id, config) {
      await ready();
      await afterReload(
        rest(`/config/automation/config/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify(config) }),
        "refused the automation"
      );
    },
    async deleteAutomation(id) {
      await ready();
      await afterReload(rest(`/config/automation/config/${encodeURIComponent(id)}`, { method: "DELETE" }), "did not delete the automation");
    },
    async blueprintPath(s, blueprint = "c4_device") {
      const used = blueprint === "c4_remote" ? s.remoteAutomations.filter((a) => a.blueprint === "c4_remote").map((a) => a.path) : blueprint === "c4_kp_led_notify" ? s.ledAlerts.map((a) => a.path) : s.automations.map((a) => a.path);
      if (used.length) return used.sort((a, b) => used.filter((x) => x === b).length - used.filter((x) => x === a).length)[0];
      return blueprint === "c4_remote" ? remotePaths[0] : blueprint === "c4_kp_led_notify" ? alertPaths[0] : blueprintPaths[0];
    },
    async setDeviceOptions(ieee, options) {
      await ready();
      const base = snap.z2m[ieee]?.base ?? "zigbee2mqtt";
      const transaction = `c4s-${Date.now()}`;
      let settle = () => {
      };
      const answered = new Promise((resolve) => {
        settle = resolve;
        setTimeout(() => resolve({ error: "Zigbee2MQTT did not answer" }), 8e3);
      });
      const sub = await mqttSubscribe(`${base}/bridge/response/device/options`, (_t, payload) => {
        try {
          const r = JSON.parse(payload);
          if (r.transaction === transaction) settle(r);
        } catch {
        }
      });
      try {
        await command({
          type: "call_service",
          domain: "mqtt",
          service: "publish",
          service_data: { topic: `${base}/bridge/request/device/options`, payload: JSON.stringify({ id: ieee, options, transaction }) }
        });
        const r = await answered;
        if (r.status !== "ok") throw new Error(`Zigbee2MQTT refused the options: ${r.error ?? r.status ?? "no answer"}`);
        snap = { ...snap, z2m: { ...snap.z2m, [ieee]: { base, options: { ...snap.z2m[ieee]?.options, ...options } } } };
        emit({ kind: "inventory" });
      } finally {
        subscriptions.delete(sub);
        command({ type: "unsubscribe_events", subscription: sub }).catch(() => {
        });
      }
    },
    async installBlueprint(path4, yaml, sourceUrl2) {
      await ready();
      await command({ type: "blueprint/save", domain: "automation", path: path4, yaml, ...sourceUrl2 ? { source_url: sourceUrl2 } : {}, allow_override: true });
      await command({ type: "call_service", domain: "automation", service: "reload", service_data: {} });
    },
    async turnOffAutomation(entityId) {
      await ready();
      await command({ type: "call_service", domain: "automation", service: "turn_off", service_data: {}, target: { entity_id: entityId } });
    },
    async setSetting(entity, value) {
      const call = settingService(entity, value);
      if (!call) throw new Error(`Studio doesn't set ${entity} to ${JSON.stringify(value)}.`);
      await ready();
      await command({ type: "call_service", domain: call.domain, service: call.service, service_data: call.data, target: { entity_id: entity } });
    },
    async runs(automationId) {
      await ready();
      const of = { domain: "automation", item_id: automationId };
      const listed2 = await command({ type: "trace/list", ...of }) ?? [];
      const newest = listed2.filter((t) => !t.not_triggered).sort((a, b) => String(b.timestamp?.start).localeCompare(String(a.timestamp?.start))).slice(0, MAX_RUNS);
      const read2 = await Promise.all(
        newest.map(async (summary) => {
          const trace = await command({ type: "trace/get", ...of, run_id: summary.run_id }).catch(() => void 0);
          return trace === void 0 ? void 0 : { summary, trace };
        })
      );
      return read2.filter((r) => r !== void 0);
    },
    mqtt,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    ready,
    close() {
      closed = true;
      ws?.close();
    }
  };
}
function oneAtATime(read2) {
  let running;
  let next;
  const start = () => {
    const run = read2().finally(() => {
      running = void 0;
    });
    running = run;
    return run;
  };
  return () => {
    if (next) return next;
    if (!running) return start();
    next = running.catch(() => {
    }).then(() => {
      next = void 0;
      return start();
    });
    return next;
  };
}
function gate() {
  let open = false;
  let release = () => {
  };
  const opened = new Promise((r) => {
    release = r;
  });
  return {
    get isOpen() {
      return open;
    },
    open() {
      open = true;
      release();
    },
    wait(ms) {
      if (open) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Home Assistant is not answering yet; try again in a moment.")), ms);
        opened.then(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  };
}

// src/server/remote-move.ts
function olderAutomationsOf(snap, remoteId) {
  return snap.remoteAutomations.filter((a) => a.blueprint !== "c4_remote" && a.inputs[remoteInputOf(a.blueprint)] === remoteId);
}
function defaultsOf(yaml) {
  if (!yaml) return void 0;
  try {
    return Object.fromEntries([...readCatalogue(yaml).inputs.values()].filter((i) => i.default !== void 0).map((i) => [i.key, i.default]));
  } catch {
    return void 0;
  }
}
async function olderDefaults(automations, installed, bundled) {
  const out = {};
  for (const a of automations) {
    const b = a.blueprint;
    if (out[b]) continue;
    const d = defaultsOf(await installed(a.path).catch(() => void 0)) ?? defaultsOf(bundled[b]);
    if (d) out[b] = d;
  }
  return out;
}
function movePlan(snap, remoteId, rules, defaults) {
  const remote = listRemotes(snap).find((r) => r.id === remoteId);
  if (!remote) return { ok: false, status: 404, error: "No such Control4 remote." };
  if (remote.automation) return { ok: false, status: 409, error: "This remote has a c4_remote automation already: edit that one." };
  const older = olderAutomationsOf(snap, remoteId);
  if (!older.length) return { ok: false, status: 409, error: "This remote has no automations of the older remote blueprints to move." };
  const automations = older.map((a) => ({
    id: a.id,
    entityId: a.entity_id,
    alias: a.alias,
    blueprint: a.blueprint,
    enabled: a.enabled,
    inputs: a.inputs
  }));
  const move = planRemoteMove({ remote: remoteId, model: remote.model, automations, rules, defaults });
  const refs = new Map(older.map((a) => [a.id, { id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled }]));
  return {
    ok: true,
    plan: {
      config: readRemoteConfig(move.inputs, rules),
      left: move.left,
      changes: move.changes,
      replaces: move.replaces.flatMap((id) => refs.get(id) ?? [])
    }
  };
}

// src/server/routes.ts
var POST_ROUTES = {
  /** A blueprint: c4_device's without a name (as the page has always asked for it), else the one named. */
  install: { path: /^(?:blueprint|blueprints\/(c4_device|c4_remote|c4_kp_led_notify))\/install$/, elsewhere: "Install from Control4 Studio's page." },
  /** An earlier copy of a blueprint, put back in place of the one Home Assistant has (the body names it by its time). */
  putBack: { path: /^blueprints\/(c4_device|c4_remote|c4_kp_led_notify)\/put-back$/, elsewhere: "Put a blueprint back from Control4 Studio's page." },
  z2mUpdate: { path: /^z2m\/update$/, elsewhere: "Update from Control4 Studio's page." },
  keycaps: { path: /^devices\/([0-9a-f]{32})\/keycaps$/, elsewhere: "Set keycaps from Control4 Studio's page." },
  appearance: { path: /^devices\/([0-9a-f]{32})\/appearance$/, elsewhere: "Change a device's look from Control4 Studio's page." },
  save: { path: /^devices\/([0-9a-f]{32})\/save$/, elsewhere: "Save from Control4 Studio's page." },
  /** A new LED alert or an edit (`alerts/save`), or one taken off or deleted (`alerts/<alert id>/remove`). */
  alert: { path: /^devices\/([0-9a-f]{32})\/alerts\/(?:save|([^/]+)\/remove)$/, elsewhere: "Change LED alerts from Control4 Studio's page." },
  setting: { path: /^devices\/([0-9a-f]{32})\/setting$/, elsewhere: "Change a device's settings from Control4 Studio's page." },
  remoteSave: { path: /^remotes\/([0-9a-f]{32})\/save$/, elsewhere: "Save from Control4 Studio's page." },
  /** What Studio keeps, read from a file: what it would change, and with `apply` in the body the change (export-import.ts). */
  studioImport: { path: /^import$/, elsewhere: "Import from Control4 Studio's page." },
  /**
   * Test this device: one read-only question to a device Studio can't set up (device-test.ts refuses any other), and
   * listening to its buttons. Neither changes the device, but both send to it or hear it through Home Assistant's MQTT.
   */
  testAsk: { path: /^devices\/([0-9a-f]{32})\/test\/ask$/, elsewhere: "Test a device from Control4 Studio's page." },
  testListen: { path: /^devices\/([0-9a-f]{32})\/test\/listen$/, elsewhere: "Test a device from Control4 Studio's page." }
};
var POST_ROUTE_NAMES = Object.keys(POST_ROUTES);
function postRoute(path4, method, headers2) {
  for (const name of POST_ROUTE_NAMES) {
    const m = POST_ROUTES[name].path.exec(path4);
    if (!m) continue;
    if (method !== "POST") return { status: 405, error: "POST only." };
    if (headers2["x-c4s"] !== "1") return { status: 403, error: POST_ROUTES[name].elsewhere };
    return { name, of: m.slice(1) };
  }
  return method === "GET" ? void 0 : { status: 405, error: "GET only." };
}

// src/server/runs.ts
async function recentRuns(store2, snap, deviceId) {
  const device = listDevices(snap).find((d) => d.id === deviceId);
  if (!device) return { ok: false, status: 404, error: "No such Control4 device." };
  const automation = device.automation?.id ?? null;
  if (!automation) return { ok: true, automation, runs: [], kept: STORED_TRACES };
  if (!store2.runs) return { ok: false, status: 501, error: "This server can't read an automation's runs." };
  const nameOf = (entity) => String(snap.states[entity]?.attributes?.friendly_name ?? entity);
  const stored = await store2.runs(automation).catch((e) => {
    throw new Error(`Home Assistant didn't give this automation's runs: ${e.message}`);
  });
  const runs = stored.map((r) => runView(r.summary, r.trace, nameOf)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { ok: true, automation, runs, kept: STORED_TRACES };
}

// src/server/z2m-deploy.ts
import { createHash as createHash3 } from "node:crypto";
var FILE = "control4.mjs";
var SAVE_ORDER = ["converter", "extension"];
var TIMEOUTS = {
  /** A converter save re-resolves every device's definition before it answers. */
  save: 6e4,
  /** The new extension publishes its status as it starts. */
  proof: 45e3,
  /** A rollback that leaves the extension alone is proven by its next minutely status. */
  rollback: 75e3,
  republish: 15e3,
  remove: 3e4
};
var SUBSCRIBE_TOPICS = [
  "+/bridge/info",
  "+/+/bridge/info",
  "+/bridge/extensions",
  "+/+/bridge/extensions",
  "+/bridge/converters",
  "+/+/bridge/converters",
  "+/bridge/response/#",
  "+/+/bridge/response/#",
  "control4/status/#"
];
var sha2562 = (data) => createHash3("sha256").update(data).digest("hex");
function buildId(extension, converter) {
  return sha2562(`${sha2562(extension)}:${sha2562(converter)}`).slice(0, 12);
}
function parse(text2) {
  if (text2 === void 0) return void 0;
  try {
    return JSON.parse(text2);
  } catch {
    return void 0;
  }
}
function codeIn(list3) {
  if (!Array.isArray(list3)) return void 0;
  const f = list3.find((x) => x?.name === FILE);
  return typeof f?.code === "string" ? f.code : void 0;
}
function plan(retained, build) {
  const json = (topic) => parse(retained.get(topic));
  const bases = [...retained.keys()].map((t) => /^(.+)\/bridge\/info$/.exec(t)?.[1]).filter((b) => b !== void 0 && !!json(`${b}/bridge/info`) && typeof json(`${b}/bridge/info`) === "object").sort();
  return bases.map((base) => {
    const info = json(`${base}/bridge/info`);
    const status = json(`control4/status/${base}`);
    const row = {
      base,
      version: typeof info.version === "string" ? info.version : void 0,
      before: typeof status?.build === "string" ? status.build : null,
      statusBefore: status && typeof status === "object" ? status : void 0,
      problemsBefore: Array.isArray(status?.problems) ? status.problems : []
    };
    if (info.config?.advanced?.enable_external_js === false) {
      return {
        ...row,
        action: "report",
        reason: "external JS is off in its Zigbee2MQTT settings (advanced.enable_external_js): turn it on first",
        kept: {}
      };
    }
    const kept = {};
    for (const kind of SAVE_ORDER) {
      const code = codeIn(json(`${base}/bridge/${kind}s`));
      if (code !== void 0) kept[kind] = code;
    }
    if (SAVE_ORDER.some((kind) => kept[kind] === void 0)) {
      const missing = SAVE_ORDER.filter((kind) => kept[kind] === void 0).map((k2) => `${k2} file`);
      return { ...row, action: "install", reason: `no control4-z2m ${missing.join(" or ")} yet`, kept };
    }
    if (row.before === build) return { ...row, action: "skip", reason: "already on this release", kept };
    return { ...row, action: "push", kept };
  });
}
function judge(status, build, problemsBefore = []) {
  const s = status;
  if (!s || typeof s !== "object" || s.build !== build) return void 0;
  const added = (Array.isArray(s.problems) ? s.problems : []).filter((p) => !problemsBefore.includes(p));
  return added.length ? `new problem${added.length > 1 ? "s" : ""}: ${added.join(", ")}` : true;
}
function saveRequest(base, kind, code, transaction) {
  return {
    topic: `${base}/bridge/request/${kind}/save`,
    response: `${base}/bridge/response/${kind}/save`,
    payload: JSON.stringify({ name: FILE, code, transaction })
  };
}
function removeRequest(base, kind, transaction) {
  return {
    topic: `${base}/bridge/request/${kind}/remove`,
    response: `${base}/bridge/response/${kind}/remove`,
    payload: JSON.stringify({ name: FILE, transaction })
  };
}
function rollbackBuild(kept) {
  return kept.extension !== void 0 && kept.converter !== void 0 ? buildId(kept.extension, kept.converter) : null;
}
async function pushInstance(io, target, release, t = TIMEOUTS) {
  const { base } = target;
  let n = 0;
  const stamp = Date.now().toString(36);
  const request = async (topic, response, payload, transaction, ms) => {
    const since2 = io.mark();
    await io.publish(topic, payload);
    const reply = await io.wait(response, since2, ms, (p) => p?.transaction === transaction ? p : void 0);
    return { reply, since: since2 };
  };
  const save = (kind, code) => {
    const transaction = `c4s-${stamp}-${++n}`;
    const r = saveRequest(base, kind, code, transaction);
    return request(r.topic, r.response, r.payload, transaction, t.save);
  };
  const remove = (kind) => {
    const transaction = `c4s-${stamp}-${++n}`;
    const r = removeRequest(base, kind, transaction);
    return request(r.topic, r.response, r.payload, transaction, t.remove);
  };
  const answer = (what, ms, reply) => !reply ? `${what}: no answer within ${ms / 1e3} s` : reply.status !== "ok" ? `${what}: ${reply.error ?? reply.status}` : void 0;
  const saved = [];
  let failure;
  let since = io.mark();
  for (const kind of SAVE_ORDER) {
    const r = await save(kind, release[kind]);
    saved.push(kind);
    failure = answer(`${kind} save`, t.save, r.reply);
    if (failure) break;
    since = r.since;
  }
  if (!failure) {
    const verdict = await io.wait(`control4/status/${base}`, since, t.proof, (s) => judge(s, release.build, target.problemsBefore));
    if (verdict === true) {
      const transaction = `c4s-${stamp}-${++n}`;
      const { reply } = await request(
        `${base}/bridge/request/control4/republish`,
        `${base}/bridge/response/control4/republish`,
        JSON.stringify({ transaction }),
        transaction,
        t.republish
      );
      const note = reply?.status === "ok" ? "" : `; Home Assistant may show old entities until Zigbee2MQTT restarts`;
      return { base, before: target.before, now: release.build, ok: true, result: `${target.action === "install" ? "installed" : "updated"}${note}` };
    }
    failure = verdict ?? `no status with the new build within ${t.proof / 1e3} s`;
  }
  const back = await rollBack(save, remove, answer, io, target, saved, t);
  return { base, before: target.before, now: back.now, ok: false, result: `failed (${failure}); ${back.result}` };
}
async function rollBack(save, remove, answer, io, target, saved, t) {
  const { base, kept } = target;
  let since;
  for (const kind of SAVE_ORDER.filter((k2) => saved.includes(k2))) {
    const code = kept[kind];
    const r = code === void 0 ? await remove(kind) : await save(kind, code);
    since ??= r.since;
    const failure = answer(`${kind} ${code === void 0 ? "removal" : "save"}`, code === void 0 ? t.remove : t.save, r.reply);
    if (failure) return { now: null, result: `undoing it was NOT confirmed (${failure}): check ${base} by hand` };
  }
  const build = rollbackBuild(kept);
  if (target.statusBefore && build) {
    const verdict = await io.wait(`control4/status/${base}`, since ?? io.mark(), t.rollback, (s) => judge(s, build, target.problemsBefore));
    if (verdict === true) return { now: build, result: "put back what it ran before" };
    return {
      now: null,
      result: `undoing it was NOT confirmed (${verdict ?? `its status didn't show the old build within ${t.rollback / 1e3} s`}): check ${base} by hand`
    };
  }
  const listed2 = (kind) => codeIn(parse(io.latest(`${base}/bridge/${kind}s`) ?? "[]")) === kept[kind];
  if (saved.every(listed2)) return { now: null, result: target.action === "install" ? "removed the files again" : "put back the old files" };
  return { now: null, result: `undoing it was NOT confirmed (its file list doesn't show the old state): check ${base} by hand` };
}
var Inbox = class {
  constructor(send2) {
    this.send = send2;
  }
  send;
  messages = [];
  waiters = /* @__PURE__ */ new Set();
  lastAt = Date.now();
  add(topic, text2) {
    const m = { topic, text: text2, json: parse(text2) };
    this.messages.push(m);
    this.lastAt = Date.now();
    for (const w of [...this.waiters]) w(m);
  }
  publish(topic, payload) {
    return this.send(topic, payload);
  }
  mark() {
    return this.messages.length;
  }
  latest(topic) {
    for (let i = this.messages.length - 1; i >= 0; i--) if (this.messages[i].topic === topic) return this.messages[i].text;
    return void 0;
  }
  /** The latest payload text of every topic. */
  retained() {
    const out = /* @__PURE__ */ new Map();
    for (const m of this.messages) out.set(m.topic, m.text);
    return out;
  }
  wait(topic, since, ms, accept) {
    for (const m of this.messages.slice(since)) {
      const v = m.topic === topic ? accept(m.json, m.text) : void 0;
      if (v !== void 0) return Promise.resolve(v);
    }
    return new Promise((resolve) => {
      const done = (v) => {
        clearTimeout(timer);
        this.waiters.delete(waiter);
        resolve(v);
      };
      const waiter = (m) => {
        const v = m.topic === topic ? accept(m.json, m.text) : void 0;
        if (v !== void 0) done(v);
      };
      const timer = setTimeout(() => done(void 0), ms);
      this.waiters.add(waiter);
    });
  }
  /** Resolves once nothing has arrived for `quietMs` (counted from the call at the earliest), or after `maxMs`. */
  async settled(quietMs, maxMs) {
    const start = Date.now();
    while (Date.now() - Math.max(this.lastAt, start) < quietMs && Date.now() - start < maxMs) await new Promise((r) => setTimeout(r, 250));
  }
};
async function checkTransport(inbox, topic, payloads, ms = 15e3) {
  for (const payload of payloads) {
    const since = inbox.mark();
    await inbox.publish(topic, payload);
    const back = await inbox.wait(topic, since, ms, (_json, text2) => text2);
    if (back !== payload) {
      throw new Error(
        back === void 0 ? `the transport check got nothing back on ${topic} within ${ms / 1e3} s` : `Home Assistant changed a payload on its way through MQTT (${payload.length} bytes sent, ${back.length} back): nothing was changed`
      );
    }
  }
}

// src/server/z2m-demo.ts
function demoBroker(instances, versions, delayMs = 0) {
  const retained = /* @__PURE__ */ new Map();
  const subs = /* @__PURE__ */ new Set();
  const later = (fn) => delayMs ? setTimeout(fn, delayMs) : queueMicrotask(fn);
  const deliver = (topic, payload, retain = false) => {
    if (retain) retained.set(topic, payload);
    for (const s of [...subs]) if (s.pattern.test(topic)) s.fn(topic, payload);
  };
  const running = /* @__PURE__ */ new Map();
  const publishState = (z) => {
    retained.set(
      `${z.base}/bridge/info`,
      JSON.stringify({ version: "2.14.3", config: { advanced: z.externalJs === void 0 ? {} : { enable_external_js: z.externalJs } } })
    );
    if (z.externalJs === false) return;
    for (const kind of ["converter", "extension"]) {
      const list3 = z.files[kind] === void 0 ? [] : [{ name: FILE, code: z.files[kind] }];
      deliver(`${z.base}/bridge/${kind}s`, JSON.stringify(list3), true);
    }
  };
  const status = (z) => {
    const ext = running.get(z.base)?.extension;
    const conv = z.files.converter;
    if (!ext) return;
    const build = conv === void 0 ? null : buildId(ext, conv);
    const payload = {
      base: z.base,
      at: (/* @__PURE__ */ new Date()).toISOString(),
      version: (build && versions.get(build)) ?? z.version ?? "dev",
      build,
      contract: 1,
      problems: [...conv === void 0 ? ["converter_missing"] : [], ...z.quirks?.problems?.(ext, conv ?? "") ?? []]
    };
    deliver(`control4/status/${z.base}`, JSON.stringify(payload), true);
  };
  for (const z of instances) {
    if (z.files.extension && z.externalJs !== false) running.set(z.base, { extension: z.files.extension });
    publishState(z);
    status(z);
  }
  const handle = (topic, payload) => {
    const m = /^(.+)\/bridge\/request\/(converter|extension|control4)\/(save|remove|republish)$/.exec(topic);
    if (!m) return deliver(topic, payload);
    const z = instances.find((x) => x.base === m[1]);
    if (!z || z.quirks?.silent?.(topic)) return;
    const p = JSON.parse(payload);
    const reply = (status2, error) => deliver(`${z.base}/bridge/response/${m[2]}/${m[3]}`, JSON.stringify({ status: status2, data: {}, transaction: p.transaction, ...error ? { error } : {} }));
    if (m[2] === "control4") {
      if (running.get(z.base)?.extension) reply("ok");
      return;
    }
    const kind = m[2];
    if (m[3] === "remove") {
      delete z.files[kind];
      if (kind === "extension") running.delete(z.base);
      publishState(z);
      return reply("ok");
    }
    z.files[kind] = p.code;
    publishState(z);
    if (z.quirks?.importFails?.(kind, String(p.code))) return reply("error", `${FILE} contains invalid code: boom`);
    if (kind === "extension") running.set(z.base, { extension: z.quirks?.startFails?.(String(p.code)) ? void 0 : p.code });
    status(z);
    reply("ok");
  };
  return {
    async subscribe(topic, fn) {
      const pattern = new RegExp(
        `^${topic.replace(/[.^$()|[\]\\{}*?]/g, "\\$&").replace(/\+/g, "[^/]+").replace(/\/#$/, "(/.*)?")}$`
      );
      const sub = { pattern, fn };
      subs.add(sub);
      for (const [t, p] of retained) if (pattern.test(t)) later(() => fn(t, p));
      return () => subs.delete(sub);
    },
    async publish(topic, payload) {
      later(() => handle(topic, payload));
    },
    instance: (base) => instances.find((x) => x.base === base)
  };
}
function memoryReleases(files2) {
  const versions = new Map(files2.map((f) => [buildId(f.extension, f.converter), f.tag.replace(/^v/, "")]));
  return {
    versions,
    async list() {
      return files2.map((f) => ({
        tag: f.tag,
        version: f.tag.replace(/^v/, ""),
        candidate: !!f.candidate,
        publishedAt: "2026-11-28T12:00:00Z",
        url: `https://github.com/home-controls/control4-z2m/releases/tag/${f.tag}`
      }));
    },
    async download(tag) {
      const f = files2.find((x) => x.tag === tag);
      if (!f) throw new Error(`control4-z2m has no release ${tag} with both files`);
      return { extension: f.extension, converter: f.converter, build: buildId(f.extension, f.converter) };
    }
  };
}
function demoZ2m() {
  const code = (kind, v) => `// control4-z2m ${v}: the demo house's ${kind}
`;
  const releases = memoryReleases([
    { tag: "v0.5.1-rc.1", candidate: true, extension: code("extension", "0.5.1-rc.1"), converter: code("converter", "0.5.1-rc.1") },
    { tag: "v0.5.0", extension: code("extension", "0.5.0"), converter: code("converter", "0.5.0") },
    { tag: "v0.4.1", extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1") }
  ]);
  const mqtt = demoBroker(
    [
      { base: "zigbee2mqtt", externalJs: true, files: { extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1") } },
      { base: "zigbee2mqtt_2", externalJs: true, files: {} },
      { base: "zigbee2mqtt_3", externalJs: false, files: {} }
    ],
    releases.versions,
    700
  );
  return { mqtt, releases };
}

// src/server/z2m-releases.ts
import { createHash as createHash4 } from "node:crypto";
var REPO = "home-controls/control4-z2m";
var ASSETS = { extension: "control4-extension.mjs", converter: "control4-converter.mjs", sums: "SHA256SUMS" };
var LIST_TTL = 10 * 6e4;
var LIST_TIMEOUT = 1e4;
var FILE_TIMEOUT = 6e4;
var headers = { Accept: "application/vnd.github+json", "User-Agent": "control4-studio" };
var isCandidate = (r) => r.prerelease || /-rc\.?\d+$/.test(r.tag_name);
function githubReleases(get = fetch) {
  let cache;
  const usable = (r) => !r.draft && Object.values(ASSETS).every((name) => r.assets.some((a) => a.name === name));
  async function all() {
    if (cache && Date.now() - cache.at < LIST_TTL) return cache.releases;
    const res = await get(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { headers, signal: AbortSignal.timeout(LIST_TIMEOUT) });
    if (!res.ok) throw new Error(`GitHub didn't list control4-z2m's releases (HTTP ${res.status})`);
    const releases = (await res.json()).filter(usable);
    cache = { at: Date.now(), releases };
    return releases;
  }
  async function bytes(url) {
    const res = await get(url, { headers: { "User-Agent": "control4-studio" }, signal: AbortSignal.timeout(FILE_TIMEOUT) });
    if (!res.ok) throw new Error(`downloading ${url.split("/").pop()}: HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return {
    async list() {
      return (await all()).map((r) => ({
        tag: r.tag_name,
        version: r.tag_name.replace(/^v/, ""),
        candidate: isCandidate(r),
        publishedAt: r.published_at,
        url: r.html_url
      })).sort((a, b) => compareVersions(b.version, a.version));
    },
    async download(tag) {
      const r = (await all()).find((x) => x.tag_name === tag);
      if (!r) throw new Error(`control4-z2m has no release ${tag} with both files`);
      const url = (name) => r.assets.find((a) => a.name === name)?.browser_download_url;
      const [extension, converter, sums] = await Promise.all([bytes(url(ASSETS.extension)), bytes(url(ASSETS.converter)), bytes(url(ASSETS.sums))]);
      const want = parseSums(sums.toString("utf8"));
      for (const [name, data] of [
        [ASSETS.extension, extension],
        [ASSETS.converter, converter]
      ]) {
        const got = createHash4("sha256").update(data).digest("hex");
        if (want.get(name) !== got) throw new Error(`${name} of ${tag} doesn't match its SHA256SUMS: not used`);
      }
      return { extension: extension.toString("utf8"), converter: converter.toString("utf8"), build: buildId(extension, converter) };
    }
  };
}
function parseSums(text2) {
  const out = /* @__PURE__ */ new Map();
  for (const line of text2.split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line.trim());
    if (m) out.set(m[2].replace(/^.*\//, ""), m[1].toLowerCase());
  }
  return out;
}

// src/server/z2m-updater.ts
import { randomUUID as randomUUID2 } from "node:crypto";
var SETTLE = { quietMs: 2e3, maxMs: 15e3 };
function updater(mqtt, releases, t = TIMEOUTS, settle = SETTLE) {
  const infos = /* @__PURE__ */ new Map();
  const statuses = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  let job;
  let running = false;
  let watching;
  const emit = () => {
    for (const fn of listeners) fn();
  };
  const json = (text2) => {
    try {
      return JSON.parse(text2);
    } catch {
      return void 0;
    }
  };
  const onInfo = (topic, payload) => {
    const info = json(payload);
    if (!info || typeof info !== "object") return;
    const ext = info.config?.advanced?.enable_external_js;
    infos.set(topic.slice(0, -"/bridge/info".length), {
      version: typeof info.version === "string" ? info.version : void 0,
      externalJs: typeof ext === "boolean" ? ext : void 0
    });
    emit();
  };
  const onStatus = (topic, payload) => {
    const s = json(payload);
    if (!s || typeof s !== "object") return;
    statuses.set(topic.slice("control4/status/".length), {
      version: typeof s.version === "string" ? s.version : void 0,
      build: typeof s.build === "string" ? s.build : null,
      problems: Array.isArray(s.problems) ? s.problems.filter((p) => typeof p === "string") : [],
      at: typeof s.at === "string" ? s.at : void 0
    });
    emit();
  };
  const watch = () => {
    const made = [];
    watching ??= (async () => {
      made.push(await mqtt.subscribe("+/bridge/info", onInfo));
      made.push(await mqtt.subscribe("+/+/bridge/info", onInfo));
      made.push(await mqtt.subscribe("control4/status/#", onStatus));
    })().catch((e) => {
      for (const off of made) off();
      watching = void 0;
      throw e;
    });
    return watching;
  };
  async function execute(j, tag, bases) {
    const step = (base) => j.steps.find((s) => s.base === base);
    const phase = (text2) => {
      j.phase = text2;
      emit();
    };
    const unsubscribe = [];
    try {
      phase(`Downloading control4-z2m ${tag}`);
      const release = await releases.download(tag);
      phase("Reading the Zigbee2MQTT instances");
      const inbox = new Inbox((topic, payload) => mqtt.publish(topic, payload));
      const check = `control4/studio/transport-check/${randomUUID2()}`;
      for (const topic of [...SUBSCRIBE_TOPICS, check]) unsubscribe.push(await mqtt.subscribe(topic, (tp, p) => inbox.add(tp, p)));
      await inbox.settled(settle.quietMs, settle.maxMs);
      const targets = plan(inbox.retained(), release.build);
      phase("Checking that Home Assistant passes the files through unchanged");
      await checkTransport(
        inbox,
        check,
        SAVE_ORDER.map((kind) => saveRequest("check", kind, release[kind], "check").payload)
      );
      let stopped;
      for (const base of bases) {
        const s = step(base);
        if (stopped) {
          Object.assign(s, { state: "skipped", result: stopped });
          continue;
        }
        const target = targets.find((x) => x.base === base);
        if (!target) {
          Object.assign(s, { state: "skipped", result: "no such Zigbee2MQTT instance on the broker now" });
          continue;
        }
        if (target.action === "skip" || target.action === "report") {
          Object.assign(s, { state: "skipped", result: target.reason });
          emit();
          continue;
        }
        Object.assign(s, { state: "working", install: target.action === "install" });
        phase(`${target.action === "install" ? "Installing on" : "Updating"} ${base}`);
        const out = await pushInstance(inbox, target, release, t);
        Object.assign(s, { state: out.ok ? "done" : "failed", result: out.result });
        if (!out.ok) stopped = `not tried: the run stopped after ${base} failed`;
        emit();
      }
    } catch (e) {
      j.error = e.message;
      for (const s of j.steps) if (s.state === "waiting") Object.assign(s, { state: "skipped", result: "not tried" });
    } finally {
      for (const off of unsubscribe) off();
      j.phase = void 0;
      j.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
      running = false;
      emit();
    }
  }
  return {
    async overview() {
      const mqttError = await watch().then(
        () => void 0,
        (e) => e instanceof Error ? e.message : String(e)
      );
      let list3 = [];
      let releasesError;
      try {
        list3 = await releases.list();
      } catch (e) {
        releasesError = e.message;
      }
      const latest = list3.find((r) => !r.candidate);
      const bases = [.../* @__PURE__ */ new Set([...infos.keys(), ...statuses.keys()])].sort();
      const instances = bases.map((base) => {
        const i = infos.get(base);
        const s = statuses.get(base);
        return {
          base,
          z2mVersion: i?.version,
          externalJs: i?.externalJs,
          version: s?.version,
          build: s?.build,
          problems: s?.problems ?? [],
          statusAt: s?.at
        };
      });
      const behind = latest ? instances.filter((x) => x.version && x.version !== "dev" && compareVersions(x.version, latest.version) < 0).length : 0;
      return { ...mqttError === void 0 ? {} : { mqttError }, instances, releases: list3, releasesError, latest, behind, job };
    },
    run(tag, bases) {
      if (running) throw new Error("An update is already running.");
      if (!bases.length) throw new Error("Pick at least one Zigbee2MQTT instance.");
      running = true;
      const j = {
        tag,
        startedAt: (/* @__PURE__ */ new Date()).toISOString(),
        steps: bases.map((base) => ({ base, install: !statuses.has(base), state: "waiting" }))
      };
      job = j;
      emit();
      void execute(j, tag, bases);
      return j;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
}

// src/server/main.ts
var INGRESS_PROXY = "172.30.32.2";
var HEALTH_PATH = "/healthz";
var LOOPBACK = /* @__PURE__ */ new Set(["127.0.0.1", "::1"]);
var PORT = Number(process.env.PORT ?? 8099);
var UNPICKABLE = /^(automation|update|event|sun|zone|person|device_tracker|conversation|tts|stt|todo|weather|image|camera|button|number|text|sensor|calendar|tag|wake_word|assist_satellite|ai_task)\./;
var here = path3.dirname(fileURLToPath(import.meta.url));
var STATIC = path3.join(here, "static");
var bundledBlueprint = fs4.readFileSync(path3.join(here, "c4_device.yaml"), "utf8");
var catalogue = readCatalogue(bundledBlueprint);
var catalogueJson = JSON.stringify({ sections: catalogue.sections, inputs: Object.fromEntries(catalogue.inputs) });
var bundledRemote = fs4.readFileSync(path3.join(here, "c4_remote.yaml"), "utf8");
var remoteRules = readRemoteRules(bundledRemote);
var remoteCatalogueJson = JSON.stringify({
  sections: remoteRules.catalogue.sections,
  inputs: Object.fromEntries(remoteRules.catalogue.inputs),
  presets: remoteRules.presets,
  repeatKeys: remoteRules.repeatKeys,
  transportKeys: remoteRules.transportKeys,
  renamed: remoteRules.renamed
});
var bundledAlert = fs4.readFileSync(path3.join(here, "c4_kp_led_notify.yaml"), "utf8");
var alertCatalogue = readCatalogue(bundledAlert);
var alertCatalogueJson = JSON.stringify({ sections: alertCatalogue.sections, inputs: Object.fromEntries(alertCatalogue.inputs) });
var BUNDLED = { c4_device: bundledBlueprint, c4_remote: bundledRemote, c4_kp_led_notify: bundledAlert };
var OLDER_BUNDLED = Object.fromEntries(
  OLDER_REMOTE_BLUEPRINTS.flatMap((b) => {
    const file = path3.join(here, "older", `${b}.yaml`);
    return fs4.existsSync(file) ? [[b, fs4.readFileSync(file, "utf8")]] : [];
  })
);
var demo = process.argv.includes("--demo") || process.env.C4S_DEMO === "1";
var inAddon = !!process.env.SUPERVISOR_TOKEN;
var endpoint = demo ? void 0 : endpointFromEnv(process.env);
var live = endpoint ? liveStore(endpoint) : void 0;
var demoAt = demo && process.env.C4S_DEMO_AT ? Date.parse(process.env.C4S_DEMO_AT) : void 0;
if (Number.isNaN(demoAt)) throw new Error(`C4S_DEMO_AT is not a time: ${process.env.C4S_DEMO_AT}`);
var demoHouse = !live && demo ? demoStore(() => demoSnapshot(c4_device_automations_default, demoAt), bundledBlueprint, bundledRemote, bundledAlert, demoAt) : void 0;
var store = live ?? demoHouse;
var demoZigbee = demoHouse ? demoZ2m() : void 0;
function makeUpdater() {
  if (live?.mqtt) return updater(live.mqtt, githubReleases());
  if (!demoHouse || !demoZigbee) return void 0;
  const house = demoHouse;
  const d = demoZigbee;
  const u = updater(d.mqtt, d.releases);
  u.subscribe(() => {
    void u.overview().then((o) => {
      for (const s of o.job?.steps ?? []) if (s.state === "done") house.control4Updated(s.base);
    });
  });
  return u;
}
var z2m = makeUpdater();
function makeTests() {
  if (live) return deviceTests({ mqtt: live.mqtt, events: (fn) => live.subscribe(fn) });
  if (!demoHouse || !demoZigbee) return deviceTests({ mqtt: void 0 });
  const house = demoHouse;
  const untested = demoUntested(demoSnapshot(c4_device_automations_default, demoAt));
  const mqtt = demoTestDevices(demoZigbee.mqtt, untested, (device, button, event) => house.pressed(device, button, event));
  return deviceTests({ mqtt, events: (fn) => house.subscribe?.(fn) ?? (() => {
  }), cue: (ieee, button, gesture) => mqtt.cue(ieee, button, gesture) });
}
var tests = makeTests();
z2m?.overview().catch(() => {
});
var NO_MQTT2 = "No MQTT through Home Assistant: is its MQTT integration set up?";
var BLUEPRINTS2 = "/homeassistant/blueprints/automation";
var installedBlueprint = demoHouse?.installedBlueprint ?? (async (p) => {
  const file = path3.resolve(BLUEPRINTS2, p);
  if (!file.startsWith(BLUEPRINTS2 + path3.sep)) return void 0;
  try {
    return await fs4.promises.readFile(file, "utf8");
  } catch {
    return void 0;
  }
});
var blueprintCopies = !endpoint ? memoryBlueprintBackups() : fileBlueprintBackups(inAddon ? "/data/blueprint-backups" : path3.resolve(here, "..", "..", ".data", "blueprint-backups"));
var sourceUrl = (blueprint) => `https://github.com/home-controls/control4-studio/blob/v${"0.9.1"}/blueprints/${blueprint}.yaml`;
var backups = !endpoint ? memoryBackups() : fileBackups(inAddon ? "/data/backups" : path3.resolve(here, "..", "..", ".data", "backups"));
var looks = !endpoint ? memoryAppearances(demo ? DEMO_LOOKS : {}) : fileAppearances(inAddon ? "/data/appearance.json" : path3.resolve(here, "..", "..", ".data", "appearance.json"));
var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".json": "application/json"
};
async function blueprintAt(house, name) {
  const snap = await house.snapshot();
  const devicePath = await house.blueprintPath(snap) ?? "control4-z2m/c4_device.yaml";
  const at = name === "c4_device" ? devicePath : await house.blueprintPath(snap, name) ?? path3.posix.join(path3.posix.dirname(devicePath), `${name}.yaml`);
  return { at, installed: await installedBlueprint(at) };
}
var installing = (blueprint, at, replaced) => ({
  blueprint,
  path: at,
  replaced,
  read: installedBlueprint
});
var REPORT_WAIT = 5e3;
async function report() {
  const inTime = (p) => Promise.race([p, new Promise((done) => setTimeout(() => done(void 0), REPORT_WAIT).unref())]).catch(() => void 0);
  const [snap, overview] = await Promise.all([store && inTime(store.snapshot()), z2m && inTime(z2m.overview())]);
  return serverReport({
    studio: "0.9.1",
    mode: store?.mode ?? "none",
    homeAssistant: store?.haVersion?.(),
    snap,
    zigbee2mqtt: overview,
    log: serverLog.lines()
  });
}
function events(req, res) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.write(": live\n\n");
  const off = store?.subscribe?.((e) => res.write(`data: ${JSON.stringify(e)}

`));
  const offZ2m = z2m?.subscribe(() => res.write(`data: ${JSON.stringify({ kind: "z2m" })}

`));
  const beat = setInterval(() => res.write(": beat\n\n"), 25e3);
  req.on("close", () => {
    off?.();
    offZ2m?.();
    clearInterval(beat);
  });
}
async function api(method, route, req, res) {
  if (method === "GET" && route === "meta")
    return send(req, res, 200, { version: "0.9.1", mode: store?.mode ?? "none", readOnly: false, configured: !!store });
  if (method === "GET" && route === "catalogue") return send(req, res, 200, catalogueJson);
  if (method === "GET" && route === "remote-catalogue") return send(req, res, 200, remoteCatalogueJson);
  if (method === "GET" && route === "alert-catalogue") return send(req, res, 200, alertCatalogueJson);
  if (method === "GET" && route === "report") return send(req, res, 200, await report());
  if (!store) return send(req, res, 503, { error: "No Home Assistant: run inside the add-on, set HA_URL and HA_TOKEN, or start with --demo." });
  if (method === "GET" && route === "events") return events(req, res);
  const post = postRoute(route, method, req.headers);
  if (post && post.name === void 0) return send(req, res, post.status, { error: post.error });
  const of = post?.of[0] ?? "";
  if (post?.name === "install") {
    const name = post.of[0] ?? "c4_device";
    const { at, installed } = await blueprintAt(store, name);
    const r = await installCopy(store, blueprintCopies, installing(name, at, installed), BUNDLED[name], sourceUrl(name));
    if (!r.ok) return send(req, res, r.status, { error: r.error });
    return send(req, res, 200, compareBlueprints(at, await installedBlueprint(at), BUNDLED[name], "0.9.1"));
  }
  if (post?.name === "putBack") {
    const name = post.of[0];
    const body = await readBody(req);
    const { at, installed } = await blueprintAt(store, name);
    const r = await putBack(store, blueprintCopies, installing(name, at, installed), body?.at);
    if (!r.ok) return send(req, res, r.status, { error: r.error });
    return send(req, res, 200, compareBlueprints(at, await installedBlueprint(at), BUNDLED[name], "0.9.1"));
  }
  if (post?.name === "z2mUpdate") {
    if (!z2m) return send(req, res, 501, { error: NO_MQTT2 });
    const body = await readBody(req);
    const offered = (await z2m.overview()).releases;
    if (typeof body.tag !== "string" || !offered.some((r) => r.tag === body.tag))
      return send(req, res, 400, { error: "That is not a control4-z2m release on offer." });
    const bases = body.bases;
    if (!Array.isArray(bases) || !bases.every((b) => typeof b === "string" && /^[\w./-]{1,100}$/.test(b)))
      return send(req, res, 400, { error: "Name the Zigbee2MQTT instances by their base topics." });
    try {
      return send(req, res, 202, { job: z2m.run(body.tag, bases) });
    } catch (e) {
      return send(req, res, 409, { error: e.message });
    }
  }
  if (post?.name === "keycaps") {
    const body = await readBody(req);
    const positions = parsePositions(body.layout);
    if (!positions || !capsOf(positions, "fitted")) return send(req, res, 400, { error: "That is not a layout the keypad's button kit makes." });
    const d = listDevices(await store.snapshot()).find((x) => x.id === of);
    if (!d || !HAS_KEYCAPS.has(d.model) || !d.ieee) return send(req, res, 404, { error: "No such configurable keypad." });
    if (!store.setDeviceOptions) return send(req, res, 501, { error: "This server can't set Zigbee2MQTT options." });
    await store.setDeviceOptions(d.ieee, { button_layout: layoutText(positions), button_numbering: "fitted" });
    return send(req, res, 200, { ok: true });
  }
  if (post?.name === "appearance") {
    const body = await readBody(req);
    if (!listDevices(await store.snapshot()).some((x) => x.id === of)) return send(req, res, 404, { error: "No such Control4 device." });
    return send(req, res, 200, { appearance: looks.set(of, body) });
  }
  if (post?.name === "save") {
    const result = await saveDevice(store, catalogue, of, await readBody(req), backups);
    return result.ok ? send(req, res, 200, result) : send(req, res, result.status, { error: result.error });
  }
  if (post?.name === "alert") {
    const body = await readBody(req);
    const alert = post.of[1];
    const result = alert ? await removeAlert(store, alertCatalogue, of, decoded(alert), body, backups) : await saveAlert(store, alertCatalogue, of, body, backups);
    return result.ok ? send(req, res, 200, result) : send(req, res, result.status, { error: result.error });
  }
  if (post?.name === "setting") {
    const result = await setDeviceSetting(store, catalogue, of, await readBody(req));
    return result.ok ? send(req, res, 200, result) : send(req, res, result.status, { error: result.error });
  }
  if (post?.name === "remoteSave") {
    const result = await saveRemote(store, remoteRules, of, await readBody(req), backups);
    return result.ok ? send(req, res, 200, result) : send(req, res, result.status, { error: result.error });
  }
  if (post?.name === "studioImport") {
    const body = await readBody(req, IMPORT_MAX_BYTES);
    const r = importFile({ snap: await store.snapshot(), looks, backups, alertCatalogue }, body);
    return r.ok ? send(req, res, 200, r) : send(req, res, r.status, { error: r.error });
  }
  if (post?.name === "testAsk") {
    const r = await tests.ask(await store.snapshot(), of, await readBody(req));
    return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, { error: r.error });
  }
  if (post?.name === "testListen") {
    const r = await tests.listen(await store.snapshot(), of, await readBody(req));
    return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, { error: r.error });
  }
  post;
  const bp = /^(?:blueprint|blueprints\/(c4_device|c4_remote|c4_kp_led_notify))$/.exec(route);
  if (bp) {
    const name = bp[1] ?? "c4_device";
    const { at, installed } = await blueprintAt(store, name);
    return send(req, res, 200, compareBlueprints(at, installed, BUNDLED[name], "0.9.1"));
  }
  const copies = /^blueprints\/(c4_device|c4_remote|c4_kp_led_notify)\/backups$/.exec(route);
  if (copies) {
    const name = copies[1];
    const { at, installed } = await blueprintAt(store, name);
    return send(req, res, 200, { path: at, backups: await copiesOf(blueprintCopies, name, installed, BUNDLED[name]) });
  }
  if (route === "z2m") return z2m ? send(req, res, 200, await z2m.overview()) : send(req, res, 501, { error: NO_MQTT2 });
  if (route === "getting-started") {
    const house = await store.snapshot();
    const checks = await Promise.all(
      STUDIO_BLUEPRINTS.map(async (name) => {
        const { at, installed } = await blueprintAt(store, name);
        const known = await store.blueprintPath(house, name) !== void 0;
        return [name, startBlueprint(compareBlueprints(at, installed, BUNDLED[name], "0.9.1"), known)];
      })
    );
    const blueprints = Object.fromEntries(checks);
    return send(req, res, 200, gettingStarted(startFacts(house, z2m ? await z2m.overview() : void 0, blueprints)));
  }
  const snap = await store.snapshot();
  if (route === "export") {
    const file = exportFile({ snap, looks, backups, alertCatalogue }, "0.9.1");
    return sendFile(req, res, exportName(file), file);
  }
  if (route === "devices")
    return send(req, res, 200, {
      devices: listDevices(snap),
      previews: devicePreviews(snap, catalogue, looks.all(), alertCatalogue),
      unsupported: listUnsupported(snap)
    });
  if (route === "entities") {
    const entities2 = Object.entries(snap.states).filter(([e]) => !UNPICKABLE.test(e)).map(([e, s]) => ({
      entity_id: e,
      name: String(s.attributes?.friendly_name ?? e),
      state: s.state,
      brightness: s.attributes?.brightness,
      ...e.startsWith("media_player.") ? { supported_features: s.attributes?.supported_features } : {}
    })).sort((a, b) => a.name.localeCompare(b.name));
    return send(req, res, 200, { entities: entities2 });
  }
  const testing = /^devices\/([0-9a-f]{32})\/test$/.exec(route);
  if (testing) {
    const overview = z2m ? await z2m.overview().catch(() => void 0) : void 0;
    const r = await tests.who(snap, testing[1], { studio: "0.9.1", homeAssistant: store.haVersion?.(), overview });
    return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, { error: r.error });
  }
  const ran = /^devices\/([0-9a-f]{32})\/runs$/.exec(route);
  if (ran) {
    const result = await recentRuns(store, snap, ran[1]);
    if (!result.ok) return send(req, res, result.status, { error: result.error });
    return send(req, res, 200, { automation: result.automation, runs: result.runs, kept: result.kept });
  }
  const detail = /^devices\/([0-9a-f]{32})(\/backups)?$/.exec(route);
  if (detail) {
    const device = deviceDetail(snap, detail[1], catalogue, looks.get(detail[1]));
    demoHouse?.noteOpened(detail[1]);
    if (!device) return send(req, res, 404, { error: "No such Control4 device." });
    const id = device.automation?.id;
    if (detail[2]) return send(req, res, 200, { backups: id ? backups.list(id).map((b) => ({ at: b.at, inputs: b.config.use_blueprint?.input ?? {} })) : [] });
    const hashOf = async (automation) => configHash(store.heldConfig?.(automation) ?? await store.storedConfig(automation));
    const alerts = await Promise.all(alertsOf(snap, device.id, alertCatalogue).map(async (a) => ({ ...a, baseHash: await hashOf(a.id) })));
    return send(req, res, 200, { device, baseHash: id ? await hashOf(id) : configHash(void 0), alerts });
  }
  if (route === "remotes") return send(req, res, 200, { remotes: listRemotes(snap), previews: remotePreviews(snap, remoteRules) });
  const moving = /^remotes\/([0-9a-f]{32})\/move$/.exec(route);
  if (moving) {
    const defaults = await olderDefaults(olderAutomationsOf(snap, moving[1]), installedBlueprint, OLDER_BUNDLED);
    const r = movePlan(snap, moving[1], remoteRules, defaults);
    return r.ok ? send(req, res, 200, r.plan) : send(req, res, r.status, { error: r.error });
  }
  const remote = /^remotes\/([0-9a-f]{32})(\/backups)?$/.exec(route);
  if (remote) {
    const detail2 = remoteDetail(snap, remote[1], remoteRules);
    demoHouse?.noteOpened(remote[1]);
    if (!detail2) return send(req, res, 404, { error: "No such Control4 remote." });
    const id = detail2.automation?.id;
    if (remote[2]) return send(req, res, 200, { backups: id ? backups.list(id).map((b) => ({ at: b.at, inputs: b.config.use_blueprint?.input ?? {} })) : [] });
    const stored = id ? store.heldConfig?.(id) ?? await store.storedConfig(id) : void 0;
    return send(req, res, 200, { remote: detail2, baseHash: configHash(stored) });
  }
  send(req, res, 404, { error: "No such API." });
}
var files = /* @__PURE__ */ new Map();
function serveStatic(req, urlPath, res) {
  const rel = urlPath === "/" ? "index.html" : decoded(urlPath).replace(/^\/+/, "");
  const file = path3.resolve(STATIC, rel);
  if (!file.startsWith(STATIC + path3.sep)) return refuse(req, res, 404, "Not found");
  let body = files.get(file);
  if (!body) {
    if (!fs4.existsSync(file) || !fs4.statSync(file).isFile()) return refuse(req, res, 404, "Not found");
    body = fs4.readFileSync(file);
    files.set(file, body);
  }
  sendBody(
    req,
    res,
    200,
    TYPES[path3.extname(file)] ?? "application/octet-stream",
    body,
    rel === "index.html" ? "no-cache" : "public, max-age=31536000, immutable"
  );
}
var server = http.createServer((req, res) => {
  const remote = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
  if (req.url === HEALTH_PATH && LOOPBACK.has(remote)) return sendBody(req, res, 200, "text/plain", "ok\n", "no-store");
  if (inAddon && remote !== INGRESS_PROXY) return refuse(req, res, 403, "Open Control4 Studio from Home Assistant's sidebar.");
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const m = /^\/api\/(.+)$/.exec(url.pathname);
    if (m) {
      api(req.method ?? "GET", m[1], req, res).catch((e) => sendThrown(req, res, e));
      return;
    }
    if (req.method !== "GET") return refuse(req, res, 405, "GET only");
    serveStatic(req, url.pathname, res);
  } catch (e) {
    sendThrown(req, res, e);
  }
});
server.listen(PORT, inAddon ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`Control4 Studio ${"0.9.1"}: ${store?.mode ?? "no Home Assistant"} on port ${PORT}`);
});
