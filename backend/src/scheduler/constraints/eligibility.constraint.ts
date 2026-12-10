import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";

export function evaluateEligibility(
    prepared: PreparedSchedulingContext,
    proposal: ProposedAssignment
): ConstraintViolationDetail[] {
    const violations: ConstraintViolationDetail[] = [];
    const employee = prepared.context.indexes.employeesById.get(proposal.employeeId);
    if (!employee) {
        violations.push({
            code: "INACTIVE_EMPLOYEE",
            message: "Employee does not exist",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { employeeExists: false }
        });
        return violations;
    }
    if (!employee.isActive) {
        violations.push({
            code: "INACTIVE_EMPLOYEE",
            message: "Employee is inactive",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    }
    const pod = prepared.context.indexes.podsById.get(employee.podId);
    if (!pod?.isActive) {
        violations.push({
            code: "INACTIVE_PARENT_ENTITY",
            message: "Employee home POD is inactive",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { podId: employee.podId }
        });
    }

    const brandProcess =
        prepared.context.indexes.brandProcessesById.get(proposal.brandProcessId);
    if (!brandProcess) {
        violations.push({
            code: "INACTIVE_PARENT_ENTITY",
            message: "Brand-process configuration does not exist",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { brandProcessExists: false }
        });
        return violations;
    }
    if (!brandProcess.isActive) {
        violations.push({
            code: "INACTIVE_PARENT_ENTITY",
            message: "Brand-process configuration is inactive",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    }
    const brand = prepared.context.indexes.brandsById.get(brandProcess.brandId);
    if (!brand?.isActive) {
        violations.push({
            code: "INACTIVE_PARENT_ENTITY",
            message: "Parent brand or brand POD is inactive",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    } else {
        const brandPod = prepared.context.indexes.podsById.get(brand.podId);
        if (!brandPod?.isActive) {
            violations.push({
                code: "INACTIVE_PARENT_ENTITY",
                message: "Parent brand POD is inactive",
                employeeId: proposal.employeeId,
                brandProcessId: proposal.brandProcessId,
                date: proposal.date,
                details: { podId: brand.podId }
            });
        }
    }
    const process = prepared.context.indexes.processesById.get(brandProcess.processId);
    if (!process?.isActive) {
        violations.push({
            code: "INACTIVE_PARENT_ENTITY",
            message: "Parent process is inactive",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    }

    const allocation =
        (prepared.context.indexes.allocationsByEmployeeId.get(proposal.employeeId) ?? [])
            .find(item =>
                item.brandProcessId === proposal.brandProcessId
                && item.isActive
            );
    if (!allocation) {
        violations.push({
            code: "INELIGIBLE_ALLOCATION",
            message: "Employee has no active allocation for the brand-process",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    } else if (allocation.allocationType !== proposal.allocationType) {
        violations.push({
            code: "INELIGIBLE_ALLOCATION",
            message: "Assignment allocation type does not match the active allocation",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {
                allocatedType: allocation.allocationType,
                proposedType: proposal.allocationType
            }
        });
    }
    return violations;
}
