package client.measures;

import common.models.security.MeasureSupport;
import fintekkers.models.position.MeasureProto;
import fintekkers.models.security.ProductTypeProto;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** LM-521: MeasureSupport and its accessor are public, called from outside common.models.security. */
class MeasureSupportPublicAccessTest {

    @Test
    void accessorAndReasonsAreCallableFromAnotherPackage() {
        MeasureSupport status = MeasureSupport.of(MeasureProto.UNKNOWN_MEASURE, ProductTypeProto.CORP_BOND);
        assertEquals(MeasureSupport.NOT_APPLICABLE, status);
        assertEquals(MeasureSupport.REASON_NOT_APPLICABLE, status.reason());
        assertEquals(MeasureSupport.REASON_NOT_IMPLEMENTED, MeasureSupport.NOT_IMPLEMENTED.toString());
    }
}
