// source: fintekkers/models/security/security.proto
/**
 * @fileoverview
 * @enhanceable
 * @suppress {missingRequire} reports error on implicit type usages.
 * @suppress {messageConventions} JS Compiler reports an error if a variable or
 *     field starts with 'MSG_' and isn't a translatable message.
 * @public
 */
// GENERATED CODE -- DO NOT EDIT!
/* eslint-disable */
// @ts-nocheck

var jspb = require('google-protobuf');
var goog = jspb;
var global = (function() {
  if (this) { return this; }
  if (typeof window !== 'undefined') { return window; }
  if (typeof global !== 'undefined') { return global; }
  if (typeof self !== 'undefined') { return self; }
  return Function('return this')();
}.call(null));

var fintekkers_models_util_decimal_value_pb = require('../../../fintekkers/models/util/decimal_value_pb.js');
goog.object.extend(proto, fintekkers_models_util_decimal_value_pb);
var fintekkers_models_util_local_date_pb = require('../../../fintekkers/models/util/local_date_pb.js');
goog.object.extend(proto, fintekkers_models_util_local_date_pb);
var fintekkers_models_util_local_timestamp_pb = require('../../../fintekkers/models/util/local_timestamp_pb.js');
goog.object.extend(proto, fintekkers_models_util_local_timestamp_pb);
var fintekkers_models_util_uuid_pb = require('../../../fintekkers/models/util/uuid_pb.js');
goog.object.extend(proto, fintekkers_models_util_uuid_pb);
var fintekkers_models_security_identifier_identifier_pb = require('../../../fintekkers/models/security/identifier/identifier_pb.js');
goog.object.extend(proto, fintekkers_models_security_identifier_identifier_pb);
var fintekkers_models_security_bond_agency_pb = require('../../../fintekkers/models/security/bond/agency_pb.js');
goog.object.extend(proto, fintekkers_models_security_bond_agency_pb);
var fintekkers_models_security_bond_issuance_pb = require('../../../fintekkers/models/security/bond/issuance_pb.js');
goog.object.extend(proto, fintekkers_models_security_bond_issuance_pb);
var fintekkers_models_security_bond_call_schedule_pb = require('../../../fintekkers/models/security/bond/call_schedule_pb.js');
goog.object.extend(proto, fintekkers_models_security_bond_call_schedule_pb);
var fintekkers_models_security_product_type_pb = require('../../../fintekkers/models/security/product_type_pb.js');
goog.object.extend(proto, fintekkers_models_security_product_type_pb);
var fintekkers_models_security_instrument_type_pb = require('../../../fintekkers/models/security/instrument_type_pb.js');
goog.object.extend(proto, fintekkers_models_security_instrument_type_pb);
var fintekkers_models_security_security_quantity_type_pb = require('../../../fintekkers/models/security/security_quantity_type_pb.js');
goog.object.extend(proto, fintekkers_models_security_security_quantity_type_pb);
var fintekkers_models_security_coupon_frequency_pb = require('../../../fintekkers/models/security/coupon_frequency_pb.js');
goog.object.extend(proto, fintekkers_models_security_coupon_frequency_pb);
var fintekkers_models_security_coupon_type_pb = require('../../../fintekkers/models/security/coupon_type_pb.js');
goog.object.extend(proto, fintekkers_models_security_coupon_type_pb);
var fintekkers_models_security_day_count_convention_pb = require('../../../fintekkers/models/security/day_count_convention_pb.js');
goog.object.extend(proto, fintekkers_models_security_day_count_convention_pb);
var fintekkers_models_security_mbs_program_pb = require('../../../fintekkers/models/security/mbs_program_pb.js');
goog.object.extend(proto, fintekkers_models_security_mbs_program_pb);
var fintekkers_models_security_index_index_type_pb = require('../../../fintekkers/models/security/index/index_type_pb.js');
goog.object.extend(proto, fintekkers_models_security_index_index_type_pb);
var fintekkers_models_util_object_type_pb = require('../../../fintekkers/models/util/object_type_pb.js');
goog.object.extend(proto, fintekkers_models_util_object_type_pb);
var fintekkers_models_util_version_pb = require('../../../fintekkers/models/util/version_pb.js');
goog.object.extend(proto, fintekkers_models_util_version_pb);
goog.exportSymbol('proto.fintekkers.models.security.BondDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.CashDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.EquityDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.FrnExtensionProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.FxSpotDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.IndexDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.MbsExtensionProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.OptionDetailsProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle', null, global);
goog.exportSymbol('proto.fintekkers.models.security.OptionDetailsProto.OptionType', null, global);
goog.exportSymbol('proto.fintekkers.models.security.OptionDetailsProto.SettlementType', null, global);
goog.exportSymbol('proto.fintekkers.models.security.SecurityProto', null, global);
goog.exportSymbol('proto.fintekkers.models.security.SecurityProto.NonBondDetailsCase', null, global);
goog.exportSymbol('proto.fintekkers.models.security.TipsExtensionProto', null, global);
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.SecurityProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, proto.fintekkers.models.security.SecurityProto.repeatedFields_, proto.fintekkers.models.security.SecurityProto.oneofGroups_);
};
goog.inherits(proto.fintekkers.models.security.SecurityProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.SecurityProto.displayName = 'proto.fintekkers.models.security.SecurityProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.BondDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, proto.fintekkers.models.security.BondDetailsProto.repeatedFields_, null);
};
goog.inherits(proto.fintekkers.models.security.BondDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.BondDetailsProto.displayName = 'proto.fintekkers.models.security.BondDetailsProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.TipsExtensionProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.TipsExtensionProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.TipsExtensionProto.displayName = 'proto.fintekkers.models.security.TipsExtensionProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.FrnExtensionProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.FrnExtensionProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.FrnExtensionProto.displayName = 'proto.fintekkers.models.security.FrnExtensionProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.MbsExtensionProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.MbsExtensionProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.MbsExtensionProto.displayName = 'proto.fintekkers.models.security.MbsExtensionProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.IndexDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, proto.fintekkers.models.security.IndexDetailsProto.repeatedFields_, null);
};
goog.inherits(proto.fintekkers.models.security.IndexDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.IndexDetailsProto.displayName = 'proto.fintekkers.models.security.IndexDetailsProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.EquityDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.EquityDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.EquityDetailsProto.displayName = 'proto.fintekkers.models.security.EquityDetailsProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.CashDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.CashDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.CashDetailsProto.displayName = 'proto.fintekkers.models.security.CashDetailsProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.FxSpotDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.FxSpotDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.FxSpotDetailsProto.displayName = 'proto.fintekkers.models.security.FxSpotDetailsProto';
}
/**
 * Generated by JsPbCodeGenerator.
 * @param {Array=} opt_data Optional initial data array, typically from a
 * server response, or constructed directly in Javascript. The array is used
 * in place and becomes part of the constructed object. It is not cloned.
 * If no data is provided, the constructed object will be empty, but still
 * valid.
 * @extends {jspb.Message}
 * @constructor
 */
proto.fintekkers.models.security.OptionDetailsProto = function(opt_data) {
  jspb.Message.initialize(this, opt_data, 0, -1, null, null);
};
goog.inherits(proto.fintekkers.models.security.OptionDetailsProto, jspb.Message);
if (goog.DEBUG && !COMPILED) {
  /**
   * @public
   * @override
   */
  proto.fintekkers.models.security.OptionDetailsProto.displayName = 'proto.fintekkers.models.security.OptionDetailsProto';
}

/**
 * List of repeated fields within this message type.
 * @private {!Array<number>}
 * @const
 */
proto.fintekkers.models.security.SecurityProto.repeatedFields_ = [17,42];

/**
 * Oneof group definitions for this message. Each group defines the field
 * numbers belonging to that group. When of these fields' value is set, all
 * other fields in the group are cleared. During deserialization, if multiple
 * fields are encountered for a group, only the last value seen will be kept.
 * @private {!Array<!Array<number>>}
 * @const
 */
proto.fintekkers.models.security.SecurityProto.oneofGroups_ = [[203,204,205,206,208]];

/**
 * @enum {number}
 */
proto.fintekkers.models.security.SecurityProto.NonBondDetailsCase = {
  NON_BOND_DETAILS_NOT_SET: 0,
  INDEX_DETAILS: 203,
  EQUITY_DETAILS: 204,
  CASH_DETAILS: 205,
  FX_SPOT_DETAILS: 206,
  OPTION_DETAILS: 208
};

/**
 * @return {proto.fintekkers.models.security.SecurityProto.NonBondDetailsCase}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getNonBondDetailsCase = function() {
  return /** @type {proto.fintekkers.models.security.SecurityProto.NonBondDetailsCase} */(jspb.Message.computeOneofCase(this, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0]));
};



if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.SecurityProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.SecurityProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.SecurityProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.SecurityProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    objectType: jspb.Message.getFieldWithDefault(msg, 1, 0),
    version: (f = msg.getVersion()) && fintekkers_models_util_version_pb.VersionProto.toObject(includeInstance, f),
    uuid: (f = msg.getUuid()) && fintekkers_models_util_uuid_pb.UUIDProto.toObject(includeInstance, f),
    asOf: (f = msg.getAsOf()) && fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.toObject(includeInstance, f),
    isLink: jspb.Message.getBooleanFieldWithDefault(msg, 7, false),
    validFrom: (f = msg.getValidFrom()) && fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.toObject(includeInstance, f),
    validTo: (f = msg.getValidTo()) && fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.toObject(includeInstance, f),
    productType: jspb.Message.getFieldWithDefault(msg, 10, 0),
    instrumentType: jspb.Message.getFieldWithDefault(msg, 16, 0),
    legsList: jspb.Message.toObjectList(msg.getLegsList(),
    proto.fintekkers.models.security.SecurityProto.toObject, includeInstance),
    assetClass: jspb.Message.getFieldWithDefault(msg, 11, ""),
    issuerName: jspb.Message.getFieldWithDefault(msg, 12, ""),
    settlementCurrency: (f = msg.getSettlementCurrency()) && proto.fintekkers.models.security.SecurityProto.toObject(includeInstance, f),
    quantityType: jspb.Message.getFieldWithDefault(msg, 14, 0),
    description: jspb.Message.getFieldWithDefault(msg, 41, ""),
    identifiersList: jspb.Message.toObjectList(msg.getIdentifiersList(),
    fintekkers_models_security_identifier_identifier_pb.IdentifierProto.toObject, includeInstance),
    bondDetails: (f = msg.getBondDetails()) && proto.fintekkers.models.security.BondDetailsProto.toObject(includeInstance, f),
    tipsExtension: (f = msg.getTipsExtension()) && proto.fintekkers.models.security.TipsExtensionProto.toObject(includeInstance, f),
    frnExtension: (f = msg.getFrnExtension()) && proto.fintekkers.models.security.FrnExtensionProto.toObject(includeInstance, f),
    indexDetails: (f = msg.getIndexDetails()) && proto.fintekkers.models.security.IndexDetailsProto.toObject(includeInstance, f),
    equityDetails: (f = msg.getEquityDetails()) && proto.fintekkers.models.security.EquityDetailsProto.toObject(includeInstance, f),
    cashDetails: (f = msg.getCashDetails()) && proto.fintekkers.models.security.CashDetailsProto.toObject(includeInstance, f),
    fxSpotDetails: (f = msg.getFxSpotDetails()) && proto.fintekkers.models.security.FxSpotDetailsProto.toObject(includeInstance, f),
    optionDetails: (f = msg.getOptionDetails()) && proto.fintekkers.models.security.OptionDetailsProto.toObject(includeInstance, f),
    mbsExtension: (f = msg.getMbsExtension()) && proto.fintekkers.models.security.MbsExtensionProto.toObject(includeInstance, f)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.SecurityProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.SecurityProto;
  return proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.SecurityProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = /** @type {!proto.fintekkers.models.util.ObjectTypeProto} */ (reader.readEnum());
      msg.setObjectType(value);
      break;
    case 2:
      var value = new fintekkers_models_util_version_pb.VersionProto;
      reader.readMessage(value,fintekkers_models_util_version_pb.VersionProto.deserializeBinaryFromReader);
      msg.setVersion(value);
      break;
    case 5:
      var value = new fintekkers_models_util_uuid_pb.UUIDProto;
      reader.readMessage(value,fintekkers_models_util_uuid_pb.UUIDProto.deserializeBinaryFromReader);
      msg.setUuid(value);
      break;
    case 6:
      var value = new fintekkers_models_util_local_timestamp_pb.LocalTimestampProto;
      reader.readMessage(value,fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.deserializeBinaryFromReader);
      msg.setAsOf(value);
      break;
    case 7:
      var value = /** @type {boolean} */ (reader.readBool());
      msg.setIsLink(value);
      break;
    case 8:
      var value = new fintekkers_models_util_local_timestamp_pb.LocalTimestampProto;
      reader.readMessage(value,fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.deserializeBinaryFromReader);
      msg.setValidFrom(value);
      break;
    case 9:
      var value = new fintekkers_models_util_local_timestamp_pb.LocalTimestampProto;
      reader.readMessage(value,fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.deserializeBinaryFromReader);
      msg.setValidTo(value);
      break;
    case 10:
      var value = /** @type {!proto.fintekkers.models.security.ProductTypeProto} */ (reader.readEnum());
      msg.setProductType(value);
      break;
    case 16:
      var value = /** @type {!proto.fintekkers.models.security.InstrumentTypeProto} */ (reader.readEnum());
      msg.setInstrumentType(value);
      break;
    case 17:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.addLegs(value);
      break;
    case 11:
      var value = /** @type {string} */ (reader.readString());
      msg.setAssetClass(value);
      break;
    case 12:
      var value = /** @type {string} */ (reader.readString());
      msg.setIssuerName(value);
      break;
    case 13:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.setSettlementCurrency(value);
      break;
    case 14:
      var value = /** @type {!proto.fintekkers.models.security.SecurityQuantityTypeProto} */ (reader.readEnum());
      msg.setQuantityType(value);
      break;
    case 41:
      var value = /** @type {string} */ (reader.readString());
      msg.setDescription(value);
      break;
    case 42:
      var value = new fintekkers_models_security_identifier_identifier_pb.IdentifierProto;
      reader.readMessage(value,fintekkers_models_security_identifier_identifier_pb.IdentifierProto.deserializeBinaryFromReader);
      msg.addIdentifiers(value);
      break;
    case 200:
      var value = new proto.fintekkers.models.security.BondDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.BondDetailsProto.deserializeBinaryFromReader);
      msg.setBondDetails(value);
      break;
    case 201:
      var value = new proto.fintekkers.models.security.TipsExtensionProto;
      reader.readMessage(value,proto.fintekkers.models.security.TipsExtensionProto.deserializeBinaryFromReader);
      msg.setTipsExtension(value);
      break;
    case 202:
      var value = new proto.fintekkers.models.security.FrnExtensionProto;
      reader.readMessage(value,proto.fintekkers.models.security.FrnExtensionProto.deserializeBinaryFromReader);
      msg.setFrnExtension(value);
      break;
    case 203:
      var value = new proto.fintekkers.models.security.IndexDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.IndexDetailsProto.deserializeBinaryFromReader);
      msg.setIndexDetails(value);
      break;
    case 204:
      var value = new proto.fintekkers.models.security.EquityDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.EquityDetailsProto.deserializeBinaryFromReader);
      msg.setEquityDetails(value);
      break;
    case 205:
      var value = new proto.fintekkers.models.security.CashDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.CashDetailsProto.deserializeBinaryFromReader);
      msg.setCashDetails(value);
      break;
    case 206:
      var value = new proto.fintekkers.models.security.FxSpotDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.FxSpotDetailsProto.deserializeBinaryFromReader);
      msg.setFxSpotDetails(value);
      break;
    case 208:
      var value = new proto.fintekkers.models.security.OptionDetailsProto;
      reader.readMessage(value,proto.fintekkers.models.security.OptionDetailsProto.deserializeBinaryFromReader);
      msg.setOptionDetails(value);
      break;
    case 207:
      var value = new proto.fintekkers.models.security.MbsExtensionProto;
      reader.readMessage(value,proto.fintekkers.models.security.MbsExtensionProto.deserializeBinaryFromReader);
      msg.setMbsExtension(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.SecurityProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.SecurityProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getObjectType();
  if (f !== 0.0) {
    writer.writeEnum(
      1,
      f
    );
  }
  f = message.getVersion();
  if (f != null) {
    writer.writeMessage(
      2,
      f,
      fintekkers_models_util_version_pb.VersionProto.serializeBinaryToWriter
    );
  }
  f = message.getUuid();
  if (f != null) {
    writer.writeMessage(
      5,
      f,
      fintekkers_models_util_uuid_pb.UUIDProto.serializeBinaryToWriter
    );
  }
  f = message.getAsOf();
  if (f != null) {
    writer.writeMessage(
      6,
      f,
      fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.serializeBinaryToWriter
    );
  }
  f = message.getIsLink();
  if (f) {
    writer.writeBool(
      7,
      f
    );
  }
  f = message.getValidFrom();
  if (f != null) {
    writer.writeMessage(
      8,
      f,
      fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.serializeBinaryToWriter
    );
  }
  f = message.getValidTo();
  if (f != null) {
    writer.writeMessage(
      9,
      f,
      fintekkers_models_util_local_timestamp_pb.LocalTimestampProto.serializeBinaryToWriter
    );
  }
  f = message.getProductType();
  if (f !== 0.0) {
    writer.writeEnum(
      10,
      f
    );
  }
  f = message.getInstrumentType();
  if (f !== 0.0) {
    writer.writeEnum(
      16,
      f
    );
  }
  f = message.getLegsList();
  if (f.length > 0) {
    writer.writeRepeatedMessage(
      17,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
  f = message.getAssetClass();
  if (f.length > 0) {
    writer.writeString(
      11,
      f
    );
  }
  f = message.getIssuerName();
  if (f.length > 0) {
    writer.writeString(
      12,
      f
    );
  }
  f = message.getSettlementCurrency();
  if (f != null) {
    writer.writeMessage(
      13,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
  f = message.getQuantityType();
  if (f !== 0.0) {
    writer.writeEnum(
      14,
      f
    );
  }
  f = message.getDescription();
  if (f.length > 0) {
    writer.writeString(
      41,
      f
    );
  }
  f = message.getIdentifiersList();
  if (f.length > 0) {
    writer.writeRepeatedMessage(
      42,
      f,
      fintekkers_models_security_identifier_identifier_pb.IdentifierProto.serializeBinaryToWriter
    );
  }
  f = message.getBondDetails();
  if (f != null) {
    writer.writeMessage(
      200,
      f,
      proto.fintekkers.models.security.BondDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getTipsExtension();
  if (f != null) {
    writer.writeMessage(
      201,
      f,
      proto.fintekkers.models.security.TipsExtensionProto.serializeBinaryToWriter
    );
  }
  f = message.getFrnExtension();
  if (f != null) {
    writer.writeMessage(
      202,
      f,
      proto.fintekkers.models.security.FrnExtensionProto.serializeBinaryToWriter
    );
  }
  f = message.getIndexDetails();
  if (f != null) {
    writer.writeMessage(
      203,
      f,
      proto.fintekkers.models.security.IndexDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getEquityDetails();
  if (f != null) {
    writer.writeMessage(
      204,
      f,
      proto.fintekkers.models.security.EquityDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getCashDetails();
  if (f != null) {
    writer.writeMessage(
      205,
      f,
      proto.fintekkers.models.security.CashDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getFxSpotDetails();
  if (f != null) {
    writer.writeMessage(
      206,
      f,
      proto.fintekkers.models.security.FxSpotDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getOptionDetails();
  if (f != null) {
    writer.writeMessage(
      208,
      f,
      proto.fintekkers.models.security.OptionDetailsProto.serializeBinaryToWriter
    );
  }
  f = message.getMbsExtension();
  if (f != null) {
    writer.writeMessage(
      207,
      f,
      proto.fintekkers.models.security.MbsExtensionProto.serializeBinaryToWriter
    );
  }
};


/**
 * optional fintekkers.models.util.ObjectTypeProto object_type = 1;
 * @return {!proto.fintekkers.models.util.ObjectTypeProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getObjectType = function() {
  return /** @type {!proto.fintekkers.models.util.ObjectTypeProto} */ (jspb.Message.getFieldWithDefault(this, 1, 0));
};


/**
 * @param {!proto.fintekkers.models.util.ObjectTypeProto} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setObjectType = function(value) {
  return jspb.Message.setProto3EnumField(this, 1, value);
};


/**
 * optional fintekkers.models.util.VersionProto version = 2;
 * @return {?proto.fintekkers.models.util.VersionProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getVersion = function() {
  return /** @type{?proto.fintekkers.models.util.VersionProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_version_pb.VersionProto, 2));
};


/**
 * @param {?proto.fintekkers.models.util.VersionProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setVersion = function(value) {
  return jspb.Message.setWrapperField(this, 2, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearVersion = function() {
  return this.setVersion(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasVersion = function() {
  return jspb.Message.getField(this, 2) != null;
};


/**
 * optional fintekkers.models.util.UUIDProto uuid = 5;
 * @return {?proto.fintekkers.models.util.UUIDProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getUuid = function() {
  return /** @type{?proto.fintekkers.models.util.UUIDProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_uuid_pb.UUIDProto, 5));
};


/**
 * @param {?proto.fintekkers.models.util.UUIDProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setUuid = function(value) {
  return jspb.Message.setWrapperField(this, 5, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearUuid = function() {
  return this.setUuid(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasUuid = function() {
  return jspb.Message.getField(this, 5) != null;
};


/**
 * optional fintekkers.models.util.LocalTimestampProto as_of = 6;
 * @return {?proto.fintekkers.models.util.LocalTimestampProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getAsOf = function() {
  return /** @type{?proto.fintekkers.models.util.LocalTimestampProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_timestamp_pb.LocalTimestampProto, 6));
};


/**
 * @param {?proto.fintekkers.models.util.LocalTimestampProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setAsOf = function(value) {
  return jspb.Message.setWrapperField(this, 6, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearAsOf = function() {
  return this.setAsOf(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasAsOf = function() {
  return jspb.Message.getField(this, 6) != null;
};


/**
 * optional bool is_link = 7;
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getIsLink = function() {
  return /** @type {boolean} */ (jspb.Message.getBooleanFieldWithDefault(this, 7, false));
};


/**
 * @param {boolean} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setIsLink = function(value) {
  return jspb.Message.setProto3BooleanField(this, 7, value);
};


/**
 * optional fintekkers.models.util.LocalTimestampProto valid_from = 8;
 * @return {?proto.fintekkers.models.util.LocalTimestampProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getValidFrom = function() {
  return /** @type{?proto.fintekkers.models.util.LocalTimestampProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_timestamp_pb.LocalTimestampProto, 8));
};


/**
 * @param {?proto.fintekkers.models.util.LocalTimestampProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setValidFrom = function(value) {
  return jspb.Message.setWrapperField(this, 8, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearValidFrom = function() {
  return this.setValidFrom(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasValidFrom = function() {
  return jspb.Message.getField(this, 8) != null;
};


/**
 * optional fintekkers.models.util.LocalTimestampProto valid_to = 9;
 * @return {?proto.fintekkers.models.util.LocalTimestampProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getValidTo = function() {
  return /** @type{?proto.fintekkers.models.util.LocalTimestampProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_timestamp_pb.LocalTimestampProto, 9));
};


/**
 * @param {?proto.fintekkers.models.util.LocalTimestampProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setValidTo = function(value) {
  return jspb.Message.setWrapperField(this, 9, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearValidTo = function() {
  return this.setValidTo(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasValidTo = function() {
  return jspb.Message.getField(this, 9) != null;
};


/**
 * optional ProductTypeProto product_type = 10;
 * @return {!proto.fintekkers.models.security.ProductTypeProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getProductType = function() {
  return /** @type {!proto.fintekkers.models.security.ProductTypeProto} */ (jspb.Message.getFieldWithDefault(this, 10, 0));
};


/**
 * @param {!proto.fintekkers.models.security.ProductTypeProto} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setProductType = function(value) {
  return jspb.Message.setProto3EnumField(this, 10, value);
};


/**
 * optional InstrumentTypeProto instrument_type = 16;
 * @return {!proto.fintekkers.models.security.InstrumentTypeProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getInstrumentType = function() {
  return /** @type {!proto.fintekkers.models.security.InstrumentTypeProto} */ (jspb.Message.getFieldWithDefault(this, 16, 0));
};


/**
 * @param {!proto.fintekkers.models.security.InstrumentTypeProto} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setInstrumentType = function(value) {
  return jspb.Message.setProto3EnumField(this, 16, value);
};


/**
 * repeated SecurityProto legs = 17;
 * @return {!Array<!proto.fintekkers.models.security.SecurityProto>}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getLegsList = function() {
  return /** @type{!Array<!proto.fintekkers.models.security.SecurityProto>} */ (
    jspb.Message.getRepeatedWrapperField(this, proto.fintekkers.models.security.SecurityProto, 17));
};


/**
 * @param {!Array<!proto.fintekkers.models.security.SecurityProto>} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setLegsList = function(value) {
  return jspb.Message.setRepeatedWrapperField(this, 17, value);
};


/**
 * @param {!proto.fintekkers.models.security.SecurityProto=} opt_value
 * @param {number=} opt_index
 * @return {!proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.addLegs = function(opt_value, opt_index) {
  return jspb.Message.addToRepeatedWrapperField(this, 17, opt_value, proto.fintekkers.models.security.SecurityProto, opt_index);
};


/**
 * Clears the list making it empty but non-null.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearLegsList = function() {
  return this.setLegsList([]);
};


/**
 * optional string asset_class = 11;
 * @return {string}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getAssetClass = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 11, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setAssetClass = function(value) {
  return jspb.Message.setProto3StringField(this, 11, value);
};


/**
 * optional string issuer_name = 12;
 * @return {string}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getIssuerName = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 12, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setIssuerName = function(value) {
  return jspb.Message.setProto3StringField(this, 12, value);
};


/**
 * optional SecurityProto settlement_currency = 13;
 * @return {?proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getSettlementCurrency = function() {
  return /** @type{?proto.fintekkers.models.security.SecurityProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.SecurityProto, 13));
};


/**
 * @param {?proto.fintekkers.models.security.SecurityProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setSettlementCurrency = function(value) {
  return jspb.Message.setWrapperField(this, 13, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearSettlementCurrency = function() {
  return this.setSettlementCurrency(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasSettlementCurrency = function() {
  return jspb.Message.getField(this, 13) != null;
};


/**
 * optional SecurityQuantityTypeProto quantity_type = 14;
 * @return {!proto.fintekkers.models.security.SecurityQuantityTypeProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getQuantityType = function() {
  return /** @type {!proto.fintekkers.models.security.SecurityQuantityTypeProto} */ (jspb.Message.getFieldWithDefault(this, 14, 0));
};


/**
 * @param {!proto.fintekkers.models.security.SecurityQuantityTypeProto} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setQuantityType = function(value) {
  return jspb.Message.setProto3EnumField(this, 14, value);
};


/**
 * optional string description = 41;
 * @return {string}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getDescription = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 41, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.setDescription = function(value) {
  return jspb.Message.setProto3StringField(this, 41, value);
};


/**
 * repeated IdentifierProto identifiers = 42;
 * @return {!Array<!proto.fintekkers.models.security.IdentifierProto>}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getIdentifiersList = function() {
  return /** @type{!Array<!proto.fintekkers.models.security.IdentifierProto>} */ (
    jspb.Message.getRepeatedWrapperField(this, fintekkers_models_security_identifier_identifier_pb.IdentifierProto, 42));
};


/**
 * @param {!Array<!proto.fintekkers.models.security.IdentifierProto>} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setIdentifiersList = function(value) {
  return jspb.Message.setRepeatedWrapperField(this, 42, value);
};


/**
 * @param {!proto.fintekkers.models.security.IdentifierProto=} opt_value
 * @param {number=} opt_index
 * @return {!proto.fintekkers.models.security.IdentifierProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.addIdentifiers = function(opt_value, opt_index) {
  return jspb.Message.addToRepeatedWrapperField(this, 42, opt_value, proto.fintekkers.models.security.IdentifierProto, opt_index);
};


/**
 * Clears the list making it empty but non-null.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearIdentifiersList = function() {
  return this.setIdentifiersList([]);
};


/**
 * optional BondDetailsProto bond_details = 200;
 * @return {?proto.fintekkers.models.security.BondDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getBondDetails = function() {
  return /** @type{?proto.fintekkers.models.security.BondDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.BondDetailsProto, 200));
};


/**
 * @param {?proto.fintekkers.models.security.BondDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setBondDetails = function(value) {
  return jspb.Message.setWrapperField(this, 200, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearBondDetails = function() {
  return this.setBondDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasBondDetails = function() {
  return jspb.Message.getField(this, 200) != null;
};


/**
 * optional TipsExtensionProto tips_extension = 201;
 * @return {?proto.fintekkers.models.security.TipsExtensionProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getTipsExtension = function() {
  return /** @type{?proto.fintekkers.models.security.TipsExtensionProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.TipsExtensionProto, 201));
};


/**
 * @param {?proto.fintekkers.models.security.TipsExtensionProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setTipsExtension = function(value) {
  return jspb.Message.setWrapperField(this, 201, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearTipsExtension = function() {
  return this.setTipsExtension(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasTipsExtension = function() {
  return jspb.Message.getField(this, 201) != null;
};


/**
 * optional FrnExtensionProto frn_extension = 202;
 * @return {?proto.fintekkers.models.security.FrnExtensionProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getFrnExtension = function() {
  return /** @type{?proto.fintekkers.models.security.FrnExtensionProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.FrnExtensionProto, 202));
};


/**
 * @param {?proto.fintekkers.models.security.FrnExtensionProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setFrnExtension = function(value) {
  return jspb.Message.setWrapperField(this, 202, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearFrnExtension = function() {
  return this.setFrnExtension(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasFrnExtension = function() {
  return jspb.Message.getField(this, 202) != null;
};


/**
 * optional IndexDetailsProto index_details = 203;
 * @return {?proto.fintekkers.models.security.IndexDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getIndexDetails = function() {
  return /** @type{?proto.fintekkers.models.security.IndexDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.IndexDetailsProto, 203));
};


/**
 * @param {?proto.fintekkers.models.security.IndexDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setIndexDetails = function(value) {
  return jspb.Message.setOneofWrapperField(this, 203, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0], value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearIndexDetails = function() {
  return this.setIndexDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasIndexDetails = function() {
  return jspb.Message.getField(this, 203) != null;
};


/**
 * optional EquityDetailsProto equity_details = 204;
 * @return {?proto.fintekkers.models.security.EquityDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getEquityDetails = function() {
  return /** @type{?proto.fintekkers.models.security.EquityDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.EquityDetailsProto, 204));
};


/**
 * @param {?proto.fintekkers.models.security.EquityDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setEquityDetails = function(value) {
  return jspb.Message.setOneofWrapperField(this, 204, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0], value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearEquityDetails = function() {
  return this.setEquityDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasEquityDetails = function() {
  return jspb.Message.getField(this, 204) != null;
};


/**
 * optional CashDetailsProto cash_details = 205;
 * @return {?proto.fintekkers.models.security.CashDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getCashDetails = function() {
  return /** @type{?proto.fintekkers.models.security.CashDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.CashDetailsProto, 205));
};


/**
 * @param {?proto.fintekkers.models.security.CashDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setCashDetails = function(value) {
  return jspb.Message.setOneofWrapperField(this, 205, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0], value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearCashDetails = function() {
  return this.setCashDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasCashDetails = function() {
  return jspb.Message.getField(this, 205) != null;
};


/**
 * optional FxSpotDetailsProto fx_spot_details = 206;
 * @return {?proto.fintekkers.models.security.FxSpotDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getFxSpotDetails = function() {
  return /** @type{?proto.fintekkers.models.security.FxSpotDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.FxSpotDetailsProto, 206));
};


/**
 * @param {?proto.fintekkers.models.security.FxSpotDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setFxSpotDetails = function(value) {
  return jspb.Message.setOneofWrapperField(this, 206, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0], value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearFxSpotDetails = function() {
  return this.setFxSpotDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasFxSpotDetails = function() {
  return jspb.Message.getField(this, 206) != null;
};


/**
 * optional OptionDetailsProto option_details = 208;
 * @return {?proto.fintekkers.models.security.OptionDetailsProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getOptionDetails = function() {
  return /** @type{?proto.fintekkers.models.security.OptionDetailsProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.OptionDetailsProto, 208));
};


/**
 * @param {?proto.fintekkers.models.security.OptionDetailsProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setOptionDetails = function(value) {
  return jspb.Message.setOneofWrapperField(this, 208, proto.fintekkers.models.security.SecurityProto.oneofGroups_[0], value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearOptionDetails = function() {
  return this.setOptionDetails(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasOptionDetails = function() {
  return jspb.Message.getField(this, 208) != null;
};


/**
 * optional MbsExtensionProto mbs_extension = 207;
 * @return {?proto.fintekkers.models.security.MbsExtensionProto}
 */
proto.fintekkers.models.security.SecurityProto.prototype.getMbsExtension = function() {
  return /** @type{?proto.fintekkers.models.security.MbsExtensionProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.MbsExtensionProto, 207));
};


/**
 * @param {?proto.fintekkers.models.security.MbsExtensionProto|undefined} value
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
*/
proto.fintekkers.models.security.SecurityProto.prototype.setMbsExtension = function(value) {
  return jspb.Message.setWrapperField(this, 207, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.SecurityProto} returns this
 */
proto.fintekkers.models.security.SecurityProto.prototype.clearMbsExtension = function() {
  return this.setMbsExtension(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.SecurityProto.prototype.hasMbsExtension = function() {
  return jspb.Message.getField(this, 207) != null;
};



/**
 * List of repeated fields within this message type.
 * @private {!Array<number>}
 * @const
 */
proto.fintekkers.models.security.BondDetailsProto.repeatedFields_ = [8,12];



if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.BondDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.BondDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.BondDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    couponRate: (f = msg.getCouponRate()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    couponType: jspb.Message.getFieldWithDefault(msg, 2, 0),
    couponFrequency: jspb.Message.getFieldWithDefault(msg, 3, 0),
    datedDate: (f = msg.getDatedDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    faceValue: (f = msg.getFaceValue()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    issueDate: (f = msg.getIssueDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    maturityDate: (f = msg.getMaturityDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    issuanceInfoList: jspb.Message.toObjectList(msg.getIssuanceInfoList(),
    fintekkers_models_security_bond_issuance_pb.IssuanceProto.toObject, includeInstance),
    callable: jspb.Message.getBooleanFieldWithDefault(msg, 9, false),
    callDate: (f = msg.getCallDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    dayCount: jspb.Message.getFieldWithDefault(msg, 11, 0),
    callScheduleList: jspb.Message.toObjectList(msg.getCallScheduleList(),
    fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto.toObject, includeInstance)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.BondDetailsProto}
 */
proto.fintekkers.models.security.BondDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.BondDetailsProto;
  return proto.fintekkers.models.security.BondDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.BondDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.BondDetailsProto}
 */
proto.fintekkers.models.security.BondDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setCouponRate(value);
      break;
    case 2:
      var value = /** @type {!proto.fintekkers.models.security.CouponTypeProto} */ (reader.readEnum());
      msg.setCouponType(value);
      break;
    case 3:
      var value = /** @type {!proto.fintekkers.models.security.CouponFrequencyProto} */ (reader.readEnum());
      msg.setCouponFrequency(value);
      break;
    case 4:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setDatedDate(value);
      break;
    case 5:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setFaceValue(value);
      break;
    case 6:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setIssueDate(value);
      break;
    case 7:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setMaturityDate(value);
      break;
    case 8:
      var value = new fintekkers_models_security_bond_issuance_pb.IssuanceProto;
      reader.readMessage(value,fintekkers_models_security_bond_issuance_pb.IssuanceProto.deserializeBinaryFromReader);
      msg.addIssuanceInfo(value);
      break;
    case 9:
      var value = /** @type {boolean} */ (reader.readBool());
      msg.setCallable(value);
      break;
    case 10:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setCallDate(value);
      break;
    case 11:
      var value = /** @type {!proto.fintekkers.models.security.DayCountConventionProto} */ (reader.readEnum());
      msg.setDayCount(value);
      break;
    case 12:
      var value = new fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto;
      reader.readMessage(value,fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto.deserializeBinaryFromReader);
      msg.addCallSchedule(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.BondDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.BondDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.BondDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getCouponRate();
  if (f != null) {
    writer.writeMessage(
      1,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getCouponType();
  if (f !== 0.0) {
    writer.writeEnum(
      2,
      f
    );
  }
  f = message.getCouponFrequency();
  if (f !== 0.0) {
    writer.writeEnum(
      3,
      f
    );
  }
  f = message.getDatedDate();
  if (f != null) {
    writer.writeMessage(
      4,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = message.getFaceValue();
  if (f != null) {
    writer.writeMessage(
      5,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getIssueDate();
  if (f != null) {
    writer.writeMessage(
      6,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = message.getMaturityDate();
  if (f != null) {
    writer.writeMessage(
      7,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = message.getIssuanceInfoList();
  if (f.length > 0) {
    writer.writeRepeatedMessage(
      8,
      f,
      fintekkers_models_security_bond_issuance_pb.IssuanceProto.serializeBinaryToWriter
    );
  }
  f = message.getCallable();
  if (f) {
    writer.writeBool(
      9,
      f
    );
  }
  f = message.getCallDate();
  if (f != null) {
    writer.writeMessage(
      10,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = /** @type {!proto.fintekkers.models.security.DayCountConventionProto} */ (jspb.Message.getField(message, 11));
  if (f != null) {
    writer.writeEnum(
      11,
      f
    );
  }
  f = message.getCallScheduleList();
  if (f.length > 0) {
    writer.writeRepeatedMessage(
      12,
      f,
      fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto.serializeBinaryToWriter
    );
  }
};


/**
 * optional fintekkers.models.util.DecimalValueProto coupon_rate = 1;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCouponRate = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 1));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setCouponRate = function(value) {
  return jspb.Message.setWrapperField(this, 1, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearCouponRate = function() {
  return this.setCouponRate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasCouponRate = function() {
  return jspb.Message.getField(this, 1) != null;
};


/**
 * optional CouponTypeProto coupon_type = 2;
 * @return {!proto.fintekkers.models.security.CouponTypeProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCouponType = function() {
  return /** @type {!proto.fintekkers.models.security.CouponTypeProto} */ (jspb.Message.getFieldWithDefault(this, 2, 0));
};


/**
 * @param {!proto.fintekkers.models.security.CouponTypeProto} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.setCouponType = function(value) {
  return jspb.Message.setProto3EnumField(this, 2, value);
};


/**
 * optional CouponFrequencyProto coupon_frequency = 3;
 * @return {!proto.fintekkers.models.security.CouponFrequencyProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCouponFrequency = function() {
  return /** @type {!proto.fintekkers.models.security.CouponFrequencyProto} */ (jspb.Message.getFieldWithDefault(this, 3, 0));
};


/**
 * @param {!proto.fintekkers.models.security.CouponFrequencyProto} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.setCouponFrequency = function(value) {
  return jspb.Message.setProto3EnumField(this, 3, value);
};


/**
 * optional fintekkers.models.util.LocalDateProto dated_date = 4;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getDatedDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 4));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setDatedDate = function(value) {
  return jspb.Message.setWrapperField(this, 4, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearDatedDate = function() {
  return this.setDatedDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasDatedDate = function() {
  return jspb.Message.getField(this, 4) != null;
};


/**
 * optional fintekkers.models.util.DecimalValueProto face_value = 5;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getFaceValue = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 5));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setFaceValue = function(value) {
  return jspb.Message.setWrapperField(this, 5, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearFaceValue = function() {
  return this.setFaceValue(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasFaceValue = function() {
  return jspb.Message.getField(this, 5) != null;
};


/**
 * optional fintekkers.models.util.LocalDateProto issue_date = 6;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getIssueDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 6));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setIssueDate = function(value) {
  return jspb.Message.setWrapperField(this, 6, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearIssueDate = function() {
  return this.setIssueDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasIssueDate = function() {
  return jspb.Message.getField(this, 6) != null;
};


/**
 * optional fintekkers.models.util.LocalDateProto maturity_date = 7;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getMaturityDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 7));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setMaturityDate = function(value) {
  return jspb.Message.setWrapperField(this, 7, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearMaturityDate = function() {
  return this.setMaturityDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasMaturityDate = function() {
  return jspb.Message.getField(this, 7) != null;
};


/**
 * repeated bond.IssuanceProto issuance_info = 8;
 * @return {!Array<!proto.fintekkers.models.security.bond.IssuanceProto>}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getIssuanceInfoList = function() {
  return /** @type{!Array<!proto.fintekkers.models.security.bond.IssuanceProto>} */ (
    jspb.Message.getRepeatedWrapperField(this, fintekkers_models_security_bond_issuance_pb.IssuanceProto, 8));
};


/**
 * @param {!Array<!proto.fintekkers.models.security.bond.IssuanceProto>} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setIssuanceInfoList = function(value) {
  return jspb.Message.setRepeatedWrapperField(this, 8, value);
};


/**
 * @param {!proto.fintekkers.models.security.bond.IssuanceProto=} opt_value
 * @param {number=} opt_index
 * @return {!proto.fintekkers.models.security.bond.IssuanceProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.addIssuanceInfo = function(opt_value, opt_index) {
  return jspb.Message.addToRepeatedWrapperField(this, 8, opt_value, proto.fintekkers.models.security.bond.IssuanceProto, opt_index);
};


/**
 * Clears the list making it empty but non-null.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearIssuanceInfoList = function() {
  return this.setIssuanceInfoList([]);
};


/**
 * optional bool callable = 9;
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCallable = function() {
  return /** @type {boolean} */ (jspb.Message.getBooleanFieldWithDefault(this, 9, false));
};


/**
 * @param {boolean} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.setCallable = function(value) {
  return jspb.Message.setProto3BooleanField(this, 9, value);
};


/**
 * optional fintekkers.models.util.LocalDateProto call_date = 10;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCallDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 10));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setCallDate = function(value) {
  return jspb.Message.setWrapperField(this, 10, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearCallDate = function() {
  return this.setCallDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasCallDate = function() {
  return jspb.Message.getField(this, 10) != null;
};


/**
 * optional DayCountConventionProto day_count = 11;
 * @return {!proto.fintekkers.models.security.DayCountConventionProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getDayCount = function() {
  return /** @type {!proto.fintekkers.models.security.DayCountConventionProto} */ (jspb.Message.getFieldWithDefault(this, 11, 0));
};


/**
 * @param {!proto.fintekkers.models.security.DayCountConventionProto} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.setDayCount = function(value) {
  return jspb.Message.setField(this, 11, value);
};


/**
 * Clears the field making it undefined.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearDayCount = function() {
  return jspb.Message.setField(this, 11, undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.hasDayCount = function() {
  return jspb.Message.getField(this, 11) != null;
};


/**
 * repeated bond.CallScheduleEntryProto call_schedule = 12;
 * @return {!Array<!proto.fintekkers.models.security.bond.CallScheduleEntryProto>}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.getCallScheduleList = function() {
  return /** @type{!Array<!proto.fintekkers.models.security.bond.CallScheduleEntryProto>} */ (
    jspb.Message.getRepeatedWrapperField(this, fintekkers_models_security_bond_call_schedule_pb.CallScheduleEntryProto, 12));
};


/**
 * @param {!Array<!proto.fintekkers.models.security.bond.CallScheduleEntryProto>} value
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
*/
proto.fintekkers.models.security.BondDetailsProto.prototype.setCallScheduleList = function(value) {
  return jspb.Message.setRepeatedWrapperField(this, 12, value);
};


/**
 * @param {!proto.fintekkers.models.security.bond.CallScheduleEntryProto=} opt_value
 * @param {number=} opt_index
 * @return {!proto.fintekkers.models.security.bond.CallScheduleEntryProto}
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.addCallSchedule = function(opt_value, opt_index) {
  return jspb.Message.addToRepeatedWrapperField(this, 12, opt_value, proto.fintekkers.models.security.bond.CallScheduleEntryProto, opt_index);
};


/**
 * Clears the list making it empty but non-null.
 * @return {!proto.fintekkers.models.security.BondDetailsProto} returns this
 */
proto.fintekkers.models.security.BondDetailsProto.prototype.clearCallScheduleList = function() {
  return this.setCallScheduleList([]);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.TipsExtensionProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.TipsExtensionProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.TipsExtensionProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    baseCpi: (f = msg.getBaseCpi()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    indexDate: (f = msg.getIndexDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    inflationIndexType: jspb.Message.getFieldWithDefault(msg, 3, 0)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.TipsExtensionProto}
 */
proto.fintekkers.models.security.TipsExtensionProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.TipsExtensionProto;
  return proto.fintekkers.models.security.TipsExtensionProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.TipsExtensionProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.TipsExtensionProto}
 */
proto.fintekkers.models.security.TipsExtensionProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setBaseCpi(value);
      break;
    case 2:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setIndexDate(value);
      break;
    case 3:
      var value = /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (reader.readEnum());
      msg.setInflationIndexType(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.TipsExtensionProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.TipsExtensionProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.TipsExtensionProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getBaseCpi();
  if (f != null) {
    writer.writeMessage(
      1,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getIndexDate();
  if (f != null) {
    writer.writeMessage(
      2,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = message.getInflationIndexType();
  if (f !== 0.0) {
    writer.writeEnum(
      3,
      f
    );
  }
};


/**
 * optional fintekkers.models.util.DecimalValueProto base_cpi = 1;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.getBaseCpi = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 1));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.TipsExtensionProto} returns this
*/
proto.fintekkers.models.security.TipsExtensionProto.prototype.setBaseCpi = function(value) {
  return jspb.Message.setWrapperField(this, 1, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.TipsExtensionProto} returns this
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.clearBaseCpi = function() {
  return this.setBaseCpi(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.hasBaseCpi = function() {
  return jspb.Message.getField(this, 1) != null;
};


/**
 * optional fintekkers.models.util.LocalDateProto index_date = 2;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.getIndexDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 2));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.TipsExtensionProto} returns this
*/
proto.fintekkers.models.security.TipsExtensionProto.prototype.setIndexDate = function(value) {
  return jspb.Message.setWrapperField(this, 2, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.TipsExtensionProto} returns this
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.clearIndexDate = function() {
  return this.setIndexDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.hasIndexDate = function() {
  return jspb.Message.getField(this, 2) != null;
};


/**
 * optional index.IndexTypeProto inflation_index_type = 3;
 * @return {!proto.fintekkers.models.security.index.IndexTypeProto}
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.getInflationIndexType = function() {
  return /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (jspb.Message.getFieldWithDefault(this, 3, 0));
};


/**
 * @param {!proto.fintekkers.models.security.index.IndexTypeProto} value
 * @return {!proto.fintekkers.models.security.TipsExtensionProto} returns this
 */
proto.fintekkers.models.security.TipsExtensionProto.prototype.setInflationIndexType = function(value) {
  return jspb.Message.setProto3EnumField(this, 3, value);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.FrnExtensionProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.FrnExtensionProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.FrnExtensionProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    spread: (f = msg.getSpread()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    referenceRateIndex: jspb.Message.getFieldWithDefault(msg, 2, 0),
    resetFrequency: jspb.Message.getFieldWithDefault(msg, 3, 0)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.FrnExtensionProto}
 */
proto.fintekkers.models.security.FrnExtensionProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.FrnExtensionProto;
  return proto.fintekkers.models.security.FrnExtensionProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.FrnExtensionProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.FrnExtensionProto}
 */
proto.fintekkers.models.security.FrnExtensionProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setSpread(value);
      break;
    case 2:
      var value = /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (reader.readEnum());
      msg.setReferenceRateIndex(value);
      break;
    case 3:
      var value = /** @type {!proto.fintekkers.models.security.CouponFrequencyProto} */ (reader.readEnum());
      msg.setResetFrequency(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.FrnExtensionProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.FrnExtensionProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.FrnExtensionProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getSpread();
  if (f != null) {
    writer.writeMessage(
      1,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getReferenceRateIndex();
  if (f !== 0.0) {
    writer.writeEnum(
      2,
      f
    );
  }
  f = message.getResetFrequency();
  if (f !== 0.0) {
    writer.writeEnum(
      3,
      f
    );
  }
};


/**
 * optional fintekkers.models.util.DecimalValueProto spread = 1;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.getSpread = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 1));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.FrnExtensionProto} returns this
*/
proto.fintekkers.models.security.FrnExtensionProto.prototype.setSpread = function(value) {
  return jspb.Message.setWrapperField(this, 1, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.FrnExtensionProto} returns this
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.clearSpread = function() {
  return this.setSpread(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.hasSpread = function() {
  return jspb.Message.getField(this, 1) != null;
};


/**
 * optional index.IndexTypeProto reference_rate_index = 2;
 * @return {!proto.fintekkers.models.security.index.IndexTypeProto}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.getReferenceRateIndex = function() {
  return /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (jspb.Message.getFieldWithDefault(this, 2, 0));
};


/**
 * @param {!proto.fintekkers.models.security.index.IndexTypeProto} value
 * @return {!proto.fintekkers.models.security.FrnExtensionProto} returns this
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.setReferenceRateIndex = function(value) {
  return jspb.Message.setProto3EnumField(this, 2, value);
};


/**
 * optional CouponFrequencyProto reset_frequency = 3;
 * @return {!proto.fintekkers.models.security.CouponFrequencyProto}
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.getResetFrequency = function() {
  return /** @type {!proto.fintekkers.models.security.CouponFrequencyProto} */ (jspb.Message.getFieldWithDefault(this, 3, 0));
};


/**
 * @param {!proto.fintekkers.models.security.CouponFrequencyProto} value
 * @return {!proto.fintekkers.models.security.FrnExtensionProto} returns this
 */
proto.fintekkers.models.security.FrnExtensionProto.prototype.setResetFrequency = function(value) {
  return jspb.Message.setProto3EnumField(this, 3, value);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.MbsExtensionProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.MbsExtensionProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.MbsExtensionProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    poolNumber: jspb.Message.getFieldWithDefault(msg, 1, ""),
    agency: jspb.Message.getFieldWithDefault(msg, 2, 0),
    wac: (f = msg.getWac()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    wam: jspb.Message.getFieldWithDefault(msg, 4, 0),
    passThroughRate: (f = msg.getPassThroughRate()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    currentFactor: (f = msg.getCurrentFactor()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    originalFaceValue: (f = msg.getOriginalFaceValue()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    currentUpb: (f = msg.getCurrentUpb()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    psaSpeed: (f = msg.getPsaSpeed()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    program: jspb.Message.getFieldWithDefault(msg, 10, 0)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.MbsExtensionProto;
  return proto.fintekkers.models.security.MbsExtensionProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.MbsExtensionProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = /** @type {string} */ (reader.readString());
      msg.setPoolNumber(value);
      break;
    case 2:
      var value = /** @type {!proto.fintekkers.models.security.bond.AgencyProto} */ (reader.readEnum());
      msg.setAgency(value);
      break;
    case 3:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setWac(value);
      break;
    case 4:
      var value = /** @type {number} */ (reader.readInt32());
      msg.setWam(value);
      break;
    case 5:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setPassThroughRate(value);
      break;
    case 6:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setCurrentFactor(value);
      break;
    case 7:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setOriginalFaceValue(value);
      break;
    case 8:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setCurrentUpb(value);
      break;
    case 9:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setPsaSpeed(value);
      break;
    case 10:
      var value = /** @type {!proto.fintekkers.models.security.MbsProgramProto} */ (reader.readEnum());
      msg.setProgram(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.MbsExtensionProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.MbsExtensionProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.MbsExtensionProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getPoolNumber();
  if (f.length > 0) {
    writer.writeString(
      1,
      f
    );
  }
  f = message.getAgency();
  if (f !== 0.0) {
    writer.writeEnum(
      2,
      f
    );
  }
  f = message.getWac();
  if (f != null) {
    writer.writeMessage(
      3,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getWam();
  if (f !== 0) {
    writer.writeInt32(
      4,
      f
    );
  }
  f = message.getPassThroughRate();
  if (f != null) {
    writer.writeMessage(
      5,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getCurrentFactor();
  if (f != null) {
    writer.writeMessage(
      6,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getOriginalFaceValue();
  if (f != null) {
    writer.writeMessage(
      7,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getCurrentUpb();
  if (f != null) {
    writer.writeMessage(
      8,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getPsaSpeed();
  if (f != null) {
    writer.writeMessage(
      9,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getProgram();
  if (f !== 0.0) {
    writer.writeEnum(
      10,
      f
    );
  }
};


/**
 * optional string pool_number = 1;
 * @return {string}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getPoolNumber = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 1, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.setPoolNumber = function(value) {
  return jspb.Message.setProto3StringField(this, 1, value);
};


/**
 * optional bond.AgencyProto agency = 2;
 * @return {!proto.fintekkers.models.security.bond.AgencyProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getAgency = function() {
  return /** @type {!proto.fintekkers.models.security.bond.AgencyProto} */ (jspb.Message.getFieldWithDefault(this, 2, 0));
};


/**
 * @param {!proto.fintekkers.models.security.bond.AgencyProto} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.setAgency = function(value) {
  return jspb.Message.setProto3EnumField(this, 2, value);
};


/**
 * optional fintekkers.models.util.DecimalValueProto wac = 3;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getWac = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 3));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setWac = function(value) {
  return jspb.Message.setWrapperField(this, 3, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearWac = function() {
  return this.setWac(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasWac = function() {
  return jspb.Message.getField(this, 3) != null;
};


/**
 * optional int32 wam = 4;
 * @return {number}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getWam = function() {
  return /** @type {number} */ (jspb.Message.getFieldWithDefault(this, 4, 0));
};


/**
 * @param {number} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.setWam = function(value) {
  return jspb.Message.setProto3IntField(this, 4, value);
};


/**
 * optional fintekkers.models.util.DecimalValueProto pass_through_rate = 5;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getPassThroughRate = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 5));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setPassThroughRate = function(value) {
  return jspb.Message.setWrapperField(this, 5, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearPassThroughRate = function() {
  return this.setPassThroughRate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasPassThroughRate = function() {
  return jspb.Message.getField(this, 5) != null;
};


/**
 * optional fintekkers.models.util.DecimalValueProto current_factor = 6;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getCurrentFactor = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 6));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setCurrentFactor = function(value) {
  return jspb.Message.setWrapperField(this, 6, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearCurrentFactor = function() {
  return this.setCurrentFactor(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasCurrentFactor = function() {
  return jspb.Message.getField(this, 6) != null;
};


/**
 * optional fintekkers.models.util.DecimalValueProto original_face_value = 7;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getOriginalFaceValue = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 7));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setOriginalFaceValue = function(value) {
  return jspb.Message.setWrapperField(this, 7, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearOriginalFaceValue = function() {
  return this.setOriginalFaceValue(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasOriginalFaceValue = function() {
  return jspb.Message.getField(this, 7) != null;
};


/**
 * optional fintekkers.models.util.DecimalValueProto current_upb = 8;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getCurrentUpb = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 8));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setCurrentUpb = function(value) {
  return jspb.Message.setWrapperField(this, 8, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearCurrentUpb = function() {
  return this.setCurrentUpb(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasCurrentUpb = function() {
  return jspb.Message.getField(this, 8) != null;
};


/**
 * optional fintekkers.models.util.DecimalValueProto psa_speed = 9;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getPsaSpeed = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 9));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
*/
proto.fintekkers.models.security.MbsExtensionProto.prototype.setPsaSpeed = function(value) {
  return jspb.Message.setWrapperField(this, 9, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.clearPsaSpeed = function() {
  return this.setPsaSpeed(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.hasPsaSpeed = function() {
  return jspb.Message.getField(this, 9) != null;
};


/**
 * optional MbsProgramProto program = 10;
 * @return {!proto.fintekkers.models.security.MbsProgramProto}
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.getProgram = function() {
  return /** @type {!proto.fintekkers.models.security.MbsProgramProto} */ (jspb.Message.getFieldWithDefault(this, 10, 0));
};


/**
 * @param {!proto.fintekkers.models.security.MbsProgramProto} value
 * @return {!proto.fintekkers.models.security.MbsExtensionProto} returns this
 */
proto.fintekkers.models.security.MbsExtensionProto.prototype.setProgram = function(value) {
  return jspb.Message.setProto3EnumField(this, 10, value);
};



/**
 * List of repeated fields within this message type.
 * @private {!Array<number>}
 * @const
 */
proto.fintekkers.models.security.IndexDetailsProto.repeatedFields_ = [2];



if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.IndexDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.IndexDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.IndexDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    indexType: jspb.Message.getFieldWithDefault(msg, 1, 0),
    constituentsList: jspb.Message.toObjectList(msg.getConstituentsList(),
    proto.fintekkers.models.security.SecurityProto.toObject, includeInstance)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.IndexDetailsProto}
 */
proto.fintekkers.models.security.IndexDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.IndexDetailsProto;
  return proto.fintekkers.models.security.IndexDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.IndexDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.IndexDetailsProto}
 */
proto.fintekkers.models.security.IndexDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (reader.readEnum());
      msg.setIndexType(value);
      break;
    case 2:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.addConstituents(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.IndexDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.IndexDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.IndexDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getIndexType();
  if (f !== 0.0) {
    writer.writeEnum(
      1,
      f
    );
  }
  f = message.getConstituentsList();
  if (f.length > 0) {
    writer.writeRepeatedMessage(
      2,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
};


/**
 * optional index.IndexTypeProto index_type = 1;
 * @return {!proto.fintekkers.models.security.index.IndexTypeProto}
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.getIndexType = function() {
  return /** @type {!proto.fintekkers.models.security.index.IndexTypeProto} */ (jspb.Message.getFieldWithDefault(this, 1, 0));
};


/**
 * @param {!proto.fintekkers.models.security.index.IndexTypeProto} value
 * @return {!proto.fintekkers.models.security.IndexDetailsProto} returns this
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.setIndexType = function(value) {
  return jspb.Message.setProto3EnumField(this, 1, value);
};


/**
 * repeated SecurityProto constituents = 2;
 * @return {!Array<!proto.fintekkers.models.security.SecurityProto>}
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.getConstituentsList = function() {
  return /** @type{!Array<!proto.fintekkers.models.security.SecurityProto>} */ (
    jspb.Message.getRepeatedWrapperField(this, proto.fintekkers.models.security.SecurityProto, 2));
};


/**
 * @param {!Array<!proto.fintekkers.models.security.SecurityProto>} value
 * @return {!proto.fintekkers.models.security.IndexDetailsProto} returns this
*/
proto.fintekkers.models.security.IndexDetailsProto.prototype.setConstituentsList = function(value) {
  return jspb.Message.setRepeatedWrapperField(this, 2, value);
};


/**
 * @param {!proto.fintekkers.models.security.SecurityProto=} opt_value
 * @param {number=} opt_index
 * @return {!proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.addConstituents = function(opt_value, opt_index) {
  return jspb.Message.addToRepeatedWrapperField(this, 2, opt_value, proto.fintekkers.models.security.SecurityProto, opt_index);
};


/**
 * Clears the list making it empty but non-null.
 * @return {!proto.fintekkers.models.security.IndexDetailsProto} returns this
 */
proto.fintekkers.models.security.IndexDetailsProto.prototype.clearConstituentsList = function() {
  return this.setConstituentsList([]);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.EquityDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.EquityDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.EquityDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.EquityDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    firstTradeDate: (f = msg.getFirstTradeDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.EquityDetailsProto}
 */
proto.fintekkers.models.security.EquityDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.EquityDetailsProto;
  return proto.fintekkers.models.security.EquityDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.EquityDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.EquityDetailsProto}
 */
proto.fintekkers.models.security.EquityDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setFirstTradeDate(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.EquityDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.EquityDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.EquityDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.EquityDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getFirstTradeDate();
  if (f != null) {
    writer.writeMessage(
      1,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
};


/**
 * optional fintekkers.models.util.LocalDateProto first_trade_date = 1;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.EquityDetailsProto.prototype.getFirstTradeDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 1));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.EquityDetailsProto} returns this
*/
proto.fintekkers.models.security.EquityDetailsProto.prototype.setFirstTradeDate = function(value) {
  return jspb.Message.setWrapperField(this, 1, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.EquityDetailsProto} returns this
 */
proto.fintekkers.models.security.EquityDetailsProto.prototype.clearFirstTradeDate = function() {
  return this.setFirstTradeDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.EquityDetailsProto.prototype.hasFirstTradeDate = function() {
  return jspb.Message.getField(this, 1) != null;
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.CashDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.CashDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.CashDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.CashDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    cashId: jspb.Message.getFieldWithDefault(msg, 1, "")
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.CashDetailsProto}
 */
proto.fintekkers.models.security.CashDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.CashDetailsProto;
  return proto.fintekkers.models.security.CashDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.CashDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.CashDetailsProto}
 */
proto.fintekkers.models.security.CashDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = /** @type {string} */ (reader.readString());
      msg.setCashId(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.CashDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.CashDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.CashDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.CashDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getCashId();
  if (f.length > 0) {
    writer.writeString(
      1,
      f
    );
  }
};


/**
 * optional string cash_id = 1;
 * @return {string}
 */
proto.fintekkers.models.security.CashDetailsProto.prototype.getCashId = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 1, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.CashDetailsProto} returns this
 */
proto.fintekkers.models.security.CashDetailsProto.prototype.setCashId = function(value) {
  return jspb.Message.setProto3StringField(this, 1, value);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.FxSpotDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.FxSpotDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.FxSpotDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    baseCurrency: (f = msg.getBaseCurrency()) && proto.fintekkers.models.security.SecurityProto.toObject(includeInstance, f),
    quoteCurrency: (f = msg.getQuoteCurrency()) && proto.fintekkers.models.security.SecurityProto.toObject(includeInstance, f),
    convention: jspb.Message.getFieldWithDefault(msg, 3, "")
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.FxSpotDetailsProto;
  return proto.fintekkers.models.security.FxSpotDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.FxSpotDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.setBaseCurrency(value);
      break;
    case 2:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.setQuoteCurrency(value);
      break;
    case 3:
      var value = /** @type {string} */ (reader.readString());
      msg.setConvention(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.FxSpotDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.FxSpotDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.FxSpotDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getBaseCurrency();
  if (f != null) {
    writer.writeMessage(
      1,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
  f = message.getQuoteCurrency();
  if (f != null) {
    writer.writeMessage(
      2,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
  f = message.getConvention();
  if (f.length > 0) {
    writer.writeString(
      3,
      f
    );
  }
};


/**
 * optional SecurityProto base_currency = 1;
 * @return {?proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.getBaseCurrency = function() {
  return /** @type{?proto.fintekkers.models.security.SecurityProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.SecurityProto, 1));
};


/**
 * @param {?proto.fintekkers.models.security.SecurityProto|undefined} value
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto} returns this
*/
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.setBaseCurrency = function(value) {
  return jspb.Message.setWrapperField(this, 1, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto} returns this
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.clearBaseCurrency = function() {
  return this.setBaseCurrency(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.hasBaseCurrency = function() {
  return jspb.Message.getField(this, 1) != null;
};


/**
 * optional SecurityProto quote_currency = 2;
 * @return {?proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.getQuoteCurrency = function() {
  return /** @type{?proto.fintekkers.models.security.SecurityProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.SecurityProto, 2));
};


/**
 * @param {?proto.fintekkers.models.security.SecurityProto|undefined} value
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto} returns this
*/
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.setQuoteCurrency = function(value) {
  return jspb.Message.setWrapperField(this, 2, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto} returns this
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.clearQuoteCurrency = function() {
  return this.setQuoteCurrency(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.hasQuoteCurrency = function() {
  return jspb.Message.getField(this, 2) != null;
};


/**
 * optional string convention = 3;
 * @return {string}
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.getConvention = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 3, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.FxSpotDetailsProto} returns this
 */
proto.fintekkers.models.security.FxSpotDetailsProto.prototype.setConvention = function(value) {
  return jspb.Message.setProto3StringField(this, 3, value);
};





if (jspb.Message.GENERATE_TO_OBJECT) {
/**
 * Creates an object representation of this proto.
 * Field names that are reserved in JavaScript and will be renamed to pb_name.
 * Optional fields that are not set will be set to undefined.
 * To access a reserved field use, foo.pb_<name>, eg, foo.pb_default.
 * For the list of reserved names please see:
 *     net/proto2/compiler/js/internal/generator.cc#kKeyword.
 * @param {boolean=} opt_includeInstance Deprecated. whether to include the
 *     JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @return {!Object}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.toObject = function(opt_includeInstance) {
  return proto.fintekkers.models.security.OptionDetailsProto.toObject(opt_includeInstance, this);
};


/**
 * Static version of the {@see toObject} method.
 * @param {boolean|undefined} includeInstance Deprecated. Whether to include
 *     the JSPB instance for transitional soy proto support:
 *     http://goto/soy-param-migration
 * @param {!proto.fintekkers.models.security.OptionDetailsProto} msg The msg instance to transform.
 * @return {!Object}
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.OptionDetailsProto.toObject = function(includeInstance, msg) {
  var f, obj = {
    optionType: jspb.Message.getFieldWithDefault(msg, 1, 0),
    strike: (f = msg.getStrike()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    expiryDate: (f = msg.getExpiryDate()) && fintekkers_models_util_local_date_pb.LocalDateProto.toObject(includeInstance, f),
    exerciseStyle: jspb.Message.getFieldWithDefault(msg, 4, 0),
    multiplier: (f = msg.getMultiplier()) && fintekkers_models_util_decimal_value_pb.DecimalValueProto.toObject(includeInstance, f),
    settlementType: jspb.Message.getFieldWithDefault(msg, 6, 0),
    underlier: (f = msg.getUnderlier()) && proto.fintekkers.models.security.SecurityProto.toObject(includeInstance, f),
    rootSymbol: jspb.Message.getFieldWithDefault(msg, 8, ""),
    underlierProductType: jspb.Message.getFieldWithDefault(msg, 9, 0)
  };

  if (includeInstance) {
    obj.$jspbMessageInstance = msg;
  }
  return obj;
};
}


/**
 * Deserializes binary data (in protobuf wire format).
 * @param {jspb.ByteSource} bytes The bytes to deserialize.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.deserializeBinary = function(bytes) {
  var reader = new jspb.BinaryReader(bytes);
  var msg = new proto.fintekkers.models.security.OptionDetailsProto;
  return proto.fintekkers.models.security.OptionDetailsProto.deserializeBinaryFromReader(msg, reader);
};


/**
 * Deserializes binary data (in protobuf wire format) from the
 * given reader into the given message object.
 * @param {!proto.fintekkers.models.security.OptionDetailsProto} msg The message object to deserialize into.
 * @param {!jspb.BinaryReader} reader The BinaryReader to use.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.deserializeBinaryFromReader = function(msg, reader) {
  while (reader.nextField()) {
    if (reader.isEndGroup()) {
      break;
    }
    var field = reader.getFieldNumber();
    switch (field) {
    case 1:
      var value = /** @type {!proto.fintekkers.models.security.OptionDetailsProto.OptionType} */ (reader.readEnum());
      msg.setOptionType(value);
      break;
    case 2:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setStrike(value);
      break;
    case 3:
      var value = new fintekkers_models_util_local_date_pb.LocalDateProto;
      reader.readMessage(value,fintekkers_models_util_local_date_pb.LocalDateProto.deserializeBinaryFromReader);
      msg.setExpiryDate(value);
      break;
    case 4:
      var value = /** @type {!proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle} */ (reader.readEnum());
      msg.setExerciseStyle(value);
      break;
    case 5:
      var value = new fintekkers_models_util_decimal_value_pb.DecimalValueProto;
      reader.readMessage(value,fintekkers_models_util_decimal_value_pb.DecimalValueProto.deserializeBinaryFromReader);
      msg.setMultiplier(value);
      break;
    case 6:
      var value = /** @type {!proto.fintekkers.models.security.OptionDetailsProto.SettlementType} */ (reader.readEnum());
      msg.setSettlementType(value);
      break;
    case 7:
      var value = new proto.fintekkers.models.security.SecurityProto;
      reader.readMessage(value,proto.fintekkers.models.security.SecurityProto.deserializeBinaryFromReader);
      msg.setUnderlier(value);
      break;
    case 8:
      var value = /** @type {string} */ (reader.readString());
      msg.setRootSymbol(value);
      break;
    case 9:
      var value = /** @type {!proto.fintekkers.models.security.ProductTypeProto} */ (reader.readEnum());
      msg.setUnderlierProductType(value);
      break;
    default:
      reader.skipField();
      break;
    }
  }
  return msg;
};


/**
 * Serializes the message to binary data (in protobuf wire format).
 * @return {!Uint8Array}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.serializeBinary = function() {
  var writer = new jspb.BinaryWriter();
  proto.fintekkers.models.security.OptionDetailsProto.serializeBinaryToWriter(this, writer);
  return writer.getResultBuffer();
};


/**
 * Serializes the given message to binary data (in protobuf wire
 * format), writing to the given BinaryWriter.
 * @param {!proto.fintekkers.models.security.OptionDetailsProto} message
 * @param {!jspb.BinaryWriter} writer
 * @suppress {unusedLocalVariables} f is only used for nested messages
 */
proto.fintekkers.models.security.OptionDetailsProto.serializeBinaryToWriter = function(message, writer) {
  var f = undefined;
  f = message.getOptionType();
  if (f !== 0.0) {
    writer.writeEnum(
      1,
      f
    );
  }
  f = message.getStrike();
  if (f != null) {
    writer.writeMessage(
      2,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getExpiryDate();
  if (f != null) {
    writer.writeMessage(
      3,
      f,
      fintekkers_models_util_local_date_pb.LocalDateProto.serializeBinaryToWriter
    );
  }
  f = message.getExerciseStyle();
  if (f !== 0.0) {
    writer.writeEnum(
      4,
      f
    );
  }
  f = message.getMultiplier();
  if (f != null) {
    writer.writeMessage(
      5,
      f,
      fintekkers_models_util_decimal_value_pb.DecimalValueProto.serializeBinaryToWriter
    );
  }
  f = message.getSettlementType();
  if (f !== 0.0) {
    writer.writeEnum(
      6,
      f
    );
  }
  f = message.getUnderlier();
  if (f != null) {
    writer.writeMessage(
      7,
      f,
      proto.fintekkers.models.security.SecurityProto.serializeBinaryToWriter
    );
  }
  f = message.getRootSymbol();
  if (f.length > 0) {
    writer.writeString(
      8,
      f
    );
  }
  f = message.getUnderlierProductType();
  if (f !== 0.0) {
    writer.writeEnum(
      9,
      f
    );
  }
};


/**
 * @enum {number}
 */
proto.fintekkers.models.security.OptionDetailsProto.OptionType = {
  OPTION_TYPE_UNKNOWN: 0,
  CALL: 1,
  PUT: 2
};

/**
 * @enum {number}
 */
proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle = {
  EXERCISE_STYLE_UNKNOWN: 0,
  AMERICAN: 1,
  EUROPEAN: 2
};

/**
 * @enum {number}
 */
proto.fintekkers.models.security.OptionDetailsProto.SettlementType = {
  SETTLEMENT_TYPE_UNKNOWN: 0,
  PHYSICAL: 1,
  CASH_SETTLED: 2
};

/**
 * optional OptionType option_type = 1;
 * @return {!proto.fintekkers.models.security.OptionDetailsProto.OptionType}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getOptionType = function() {
  return /** @type {!proto.fintekkers.models.security.OptionDetailsProto.OptionType} */ (jspb.Message.getFieldWithDefault(this, 1, 0));
};


/**
 * @param {!proto.fintekkers.models.security.OptionDetailsProto.OptionType} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.setOptionType = function(value) {
  return jspb.Message.setProto3EnumField(this, 1, value);
};


/**
 * optional fintekkers.models.util.DecimalValueProto strike = 2;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getStrike = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 2));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
*/
proto.fintekkers.models.security.OptionDetailsProto.prototype.setStrike = function(value) {
  return jspb.Message.setWrapperField(this, 2, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.clearStrike = function() {
  return this.setStrike(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.hasStrike = function() {
  return jspb.Message.getField(this, 2) != null;
};


/**
 * optional fintekkers.models.util.LocalDateProto expiry_date = 3;
 * @return {?proto.fintekkers.models.util.LocalDateProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getExpiryDate = function() {
  return /** @type{?proto.fintekkers.models.util.LocalDateProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_local_date_pb.LocalDateProto, 3));
};


/**
 * @param {?proto.fintekkers.models.util.LocalDateProto|undefined} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
*/
proto.fintekkers.models.security.OptionDetailsProto.prototype.setExpiryDate = function(value) {
  return jspb.Message.setWrapperField(this, 3, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.clearExpiryDate = function() {
  return this.setExpiryDate(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.hasExpiryDate = function() {
  return jspb.Message.getField(this, 3) != null;
};


/**
 * optional ExerciseStyle exercise_style = 4;
 * @return {!proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getExerciseStyle = function() {
  return /** @type {!proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle} */ (jspb.Message.getFieldWithDefault(this, 4, 0));
};


/**
 * @param {!proto.fintekkers.models.security.OptionDetailsProto.ExerciseStyle} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.setExerciseStyle = function(value) {
  return jspb.Message.setProto3EnumField(this, 4, value);
};


/**
 * optional fintekkers.models.util.DecimalValueProto multiplier = 5;
 * @return {?proto.fintekkers.models.util.DecimalValueProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getMultiplier = function() {
  return /** @type{?proto.fintekkers.models.util.DecimalValueProto} */ (
    jspb.Message.getWrapperField(this, fintekkers_models_util_decimal_value_pb.DecimalValueProto, 5));
};


/**
 * @param {?proto.fintekkers.models.util.DecimalValueProto|undefined} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
*/
proto.fintekkers.models.security.OptionDetailsProto.prototype.setMultiplier = function(value) {
  return jspb.Message.setWrapperField(this, 5, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.clearMultiplier = function() {
  return this.setMultiplier(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.hasMultiplier = function() {
  return jspb.Message.getField(this, 5) != null;
};


/**
 * optional SettlementType settlement_type = 6;
 * @return {!proto.fintekkers.models.security.OptionDetailsProto.SettlementType}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getSettlementType = function() {
  return /** @type {!proto.fintekkers.models.security.OptionDetailsProto.SettlementType} */ (jspb.Message.getFieldWithDefault(this, 6, 0));
};


/**
 * @param {!proto.fintekkers.models.security.OptionDetailsProto.SettlementType} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.setSettlementType = function(value) {
  return jspb.Message.setProto3EnumField(this, 6, value);
};


/**
 * optional SecurityProto underlier = 7;
 * @return {?proto.fintekkers.models.security.SecurityProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getUnderlier = function() {
  return /** @type{?proto.fintekkers.models.security.SecurityProto} */ (
    jspb.Message.getWrapperField(this, proto.fintekkers.models.security.SecurityProto, 7));
};


/**
 * @param {?proto.fintekkers.models.security.SecurityProto|undefined} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
*/
proto.fintekkers.models.security.OptionDetailsProto.prototype.setUnderlier = function(value) {
  return jspb.Message.setWrapperField(this, 7, value);
};


/**
 * Clears the message field making it undefined.
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.clearUnderlier = function() {
  return this.setUnderlier(undefined);
};


/**
 * Returns whether this field is set.
 * @return {boolean}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.hasUnderlier = function() {
  return jspb.Message.getField(this, 7) != null;
};


/**
 * optional string root_symbol = 8;
 * @return {string}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getRootSymbol = function() {
  return /** @type {string} */ (jspb.Message.getFieldWithDefault(this, 8, ""));
};


/**
 * @param {string} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.setRootSymbol = function(value) {
  return jspb.Message.setProto3StringField(this, 8, value);
};


/**
 * optional ProductTypeProto underlier_product_type = 9;
 * @return {!proto.fintekkers.models.security.ProductTypeProto}
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.getUnderlierProductType = function() {
  return /** @type {!proto.fintekkers.models.security.ProductTypeProto} */ (jspb.Message.getFieldWithDefault(this, 9, 0));
};


/**
 * @param {!proto.fintekkers.models.security.ProductTypeProto} value
 * @return {!proto.fintekkers.models.security.OptionDetailsProto} returns this
 */
proto.fintekkers.models.security.OptionDetailsProto.prototype.setUnderlierProductType = function(value) {
  return jspb.Message.setProto3EnumField(this, 9, value);
};


goog.object.extend(exports, proto.fintekkers.models.security);
