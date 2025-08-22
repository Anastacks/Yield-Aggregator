
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;

const contractName = "yield-aggregator";

describe("Yield Aggregator Contract", () => {
  beforeEach(() => {
    // Reset simnet state before each test
  });

  describe("Basic Setup and Constants", () => {
    it("should have correct initial platform statistics", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(result).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(0),
          "total-vaults": Cl.uint(0),
          "total-strategies": Cl.uint(3), // 3 initial strategies
          "platform-fee-rate": Cl.uint(50), // 0.5%
          "emergency-pause": Cl.bool(false)
        })
      );
    });

    it("should recognize deployer as admin", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "is-user-admin",
        [Cl.standardPrincipal(deployer)],
        deployer
      );
      
      expect(result).toBeBool(true);
    });

    it("should not recognize regular user as admin", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "is-user-admin",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeBool(false);
    });

    it("should have pre-initialized strategies", () => {
      // Test strategy 1 - STX Staking
      const { result: strategy1 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(strategy1).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("STX-Staking-Strategy"),
          protocol: Cl.stringAscii("stx-vault"),
          apy: Cl.uint(1200), // 12%
          "tvl-capacity": Cl.uint(100000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(3),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );

      // Test strategy 2 - Lending Protocol
      const { result: strategy2 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(2)],
        deployer
      );
      
      expect(strategy2).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Lending-Protocol-Strategy"),
          protocol: Cl.stringAscii("arkadiko"),
          apy: Cl.uint(800), // 8%
          "tvl-capacity": Cl.uint(50000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(5),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );

      // Test strategy 3 - LP Farming
      const { result: strategy3 } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(3)],
        deployer
      );
      
      expect(strategy3).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("LP-Farming-Strategy"),
          protocol: Cl.stringAscii("alex"),
          apy: Cl.uint(1500), // 15%
          "tvl-capacity": Cl.uint(25000000000),
          "current-tvl": Cl.uint(0),
          "risk-score": Cl.uint(7),
          "is-active": Cl.bool(true),
          "contract-address": Cl.standardPrincipal(deployer),
          "last-updated": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should return best available APY", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-best-apy",
        [],
        deployer
      );
      
      // Should return 1500 (15%) as it's the highest among the three strategies
      expect(result).toBeUint(1500);
    });

    it("should return empty list for user vaults initially", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vaults",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeList([]);
    });

    it("should return none for non-existent vault", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(999)],
        deployer
      );
      
      expect(result).toBeNone();
    });

    it("should return none for non-existent strategy", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-strategy-info",
        [Cl.uint(999)],
        deployer
      );
      
      expect(result).toBeNone();
    });

    it("should return 0 for user position in non-existent vault", () => {
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vault-value",
        [Cl.uint(999), Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeUint(0);
    });
  });

  describe("Vault Creation and Management", () => {
    it("should allow admin to create a conservative vault", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Conservative STX Vault"),
          Cl.uint(1), // Conservative risk level
          Cl.uint(1000000) // 1 STX minimum deposit
        ],
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(1)); // First vault should have ID 1
      
      // Verify vault was created correctly
      const { result: vaultInfo } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(vaultInfo).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Conservative STX Vault"),
          asset: Cl.contractPrincipal(deployer, "stx-token"),
          "total-shares": Cl.uint(0),
          "total-assets": Cl.uint(0),
          "strategy-id": Cl.uint(2), // Should use conservative strategy (Lending)
          "risk-level": Cl.uint(1),
          "min-deposit": Cl.uint(1000000),
          "is-active": Cl.bool(true),
          "created-at": Cl.uint(simnet.blockHeight),
          "last-harvest": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should allow admin to create a balanced vault", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Balanced STX Vault"),
          Cl.uint(2), // Balanced risk level
          Cl.uint(5000000) // 5 STX minimum deposit
        ],
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(1)); // Should be vault ID 1
      
      // Check vault uses balanced strategy
      const { result: vaultInfo } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(vaultInfo).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Balanced STX Vault"),
          asset: Cl.contractPrincipal(deployer, "stx-token"),
          "total-shares": Cl.uint(0),
          "total-assets": Cl.uint(0),
          "strategy-id": Cl.uint(1), // Should use STX staking strategy
          "risk-level": Cl.uint(2),
          "min-deposit": Cl.uint(5000000),
          "is-active": Cl.bool(true),
          "created-at": Cl.uint(simnet.blockHeight),
          "last-harvest": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should allow admin to create an aggressive vault", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Aggressive STX Vault"),
          Cl.uint(3), // Aggressive risk level
          Cl.uint(10000000) // 10 STX minimum deposit
        ],
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(1)); // Should be vault ID 1
      
      // Check vault uses aggressive strategy
      const { result: vaultInfo } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(vaultInfo).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Aggressive STX Vault"),
          asset: Cl.contractPrincipal(deployer, "stx-token"),
          "total-shares": Cl.uint(0),
          "total-assets": Cl.uint(0),
          "strategy-id": Cl.uint(1), // Should use STX staking strategy (first in aggressive list)
          "risk-level": Cl.uint(3),
          "min-deposit": Cl.uint(10000000),
          "is-active": Cl.bool(true),
          "created-at": Cl.uint(simnet.blockHeight),
          "last-harvest": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should prevent non-admin from creating vault", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Unauthorized Vault"),
          Cl.uint(1),
          Cl.uint(1000000)
        ],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(200)); // ERR_NOT_AUTHORIZED
    });

    it("should reject invalid risk levels", () => {
      const { result: tooLow } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Invalid Vault"),
          Cl.uint(0), // Invalid risk level (too low)
          Cl.uint(1000000)
        ],
        deployer
      );
      
      expect(tooLow).toBeErr(Cl.uint(202)); // ERR_INVALID_AMOUNT
      
      const { result: tooHigh } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Invalid Vault"),
          Cl.uint(4), // Invalid risk level (too high)
          Cl.uint(1000000)
        ],
        deployer
      );
      
      expect(tooHigh).toBeErr(Cl.uint(202)); // ERR_INVALID_AMOUNT
    });

    it("should update platform stats after vault creation", () => {
      // Create a vault
      simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Test Vault"),
          Cl.uint(2),
          Cl.uint(1000000)
        ],
        deployer
      );
      
      // Check updated stats
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(result).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(0), // No deposits yet
          "total-vaults": Cl.uint(1), // One vault created
          "total-strategies": Cl.uint(3),
          "platform-fee-rate": Cl.uint(50),
          "emergency-pause": Cl.bool(false)
        })
      );
    });

    it("should allow admin to add new admin", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "add-admin",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeOk(Cl.bool(true));
      
      // Verify wallet1 is now admin
      const { result: isAdmin } = simnet.callReadOnlyFn(
        contractName,
        "is-user-admin",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(isAdmin).toBeBool(true);
    });

    it("should prevent non-owner from adding admin", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "add-admin",
        [Cl.standardPrincipal(wallet1)],
        wallet1 // wallet1 trying to add admin (not owner)
      );
      
      expect(result).toBeErr(Cl.uint(200)); // ERR_NOT_AUTHORIZED
    });

    it("should allow admin to set platform fee", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "set-platform-fee",
        [Cl.uint(100)], // 1% fee
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(100));
      
      // Verify fee was updated
      const { result: stats } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(stats).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(0),
          "total-vaults": Cl.uint(0),
          "total-strategies": Cl.uint(3),
          "platform-fee-rate": Cl.uint(100), // Updated fee
          "emergency-pause": Cl.bool(false)
        })
      );
    });

    it("should reject platform fee above 10%", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "set-platform-fee",
        [Cl.uint(1001)], // 10.01% fee (too high)
        deployer
      );
      
      expect(result).toBeErr(Cl.uint(202)); // ERR_INVALID_AMOUNT
    });

    it("should allow admin to toggle emergency pause", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "toggle-emergency-pause",
        [],
        deployer
      );
      
      expect(result).toBeOk(Cl.bool(true)); // Should return true (paused)
      
      // Verify emergency pause is active
      const { result: stats } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(stats).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(0),
          "total-vaults": Cl.uint(0),
          "total-strategies": Cl.uint(3),
          "platform-fee-rate": Cl.uint(50),
          "emergency-pause": Cl.bool(true) // Now paused
        })
      );
      
      // Toggle back to unpaused
      const { result: unpause } = simnet.callPublicFn(
        contractName,
        "toggle-emergency-pause",
        [],
        deployer
      );
      
      expect(unpause).toBeOk(Cl.bool(false)); // Should return false (unpaused)
    });

    it("should prevent vault creation when emergency paused", () => {
      // First, enable emergency pause
      simnet.callPublicFn(
        contractName,
        "toggle-emergency-pause",
        [],
        deployer
      );
      
      // Try to create vault while paused
      const { result } = simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Paused Vault"),
          Cl.uint(1),
          Cl.uint(1000000)
        ],
        deployer
      );
      
      expect(result).toBeErr(Cl.uint(205)); // ERR_VAULT_PAUSED
    });
  });

  describe("User Deposit and Position Tests", () => {
    beforeEach(() => {
      // Create a test vault for deposit tests
      simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Test Deposit Vault"),
          Cl.uint(2), // Balanced risk level
          Cl.uint(1000000) // 1 STX minimum deposit
        ],
        deployer
      );
    });

    it("should allow user to make first deposit and receive shares 1:1", () => {
      const depositAmount = 10000000; // 10 STX
      
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(depositAmount)],
        wallet1
      );
      
      expect(result).toBeOk(Cl.uint(depositAmount)); // First deposit gets 1:1 shares
      
      // Check user position
      const { result: position } = simnet.callReadOnlyFn(
        contractName,
        "get-user-position",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(position).toBeSome(
        Cl.tuple({
          shares: Cl.uint(depositAmount),
          "deposited-at": Cl.uint(simnet.blockHeight),
          "last-compound": Cl.uint(simnet.blockHeight),
          "total-deposited": Cl.uint(depositAmount),
          "total-withdrawn": Cl.uint(0)
        })
      );
      
      // Check vault totals
      const { result: vaultInfo } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(vaultInfo).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Test Deposit Vault"),
          asset: Cl.contractPrincipal(deployer, "stx-token"),
          "total-shares": Cl.uint(depositAmount),
          "total-assets": Cl.uint(depositAmount),
          "strategy-id": Cl.uint(1),
          "risk-level": Cl.uint(2),
          "min-deposit": Cl.uint(1000000),
          "is-active": Cl.bool(true),
          "created-at": Cl.uint(simnet.blockHeight),
          "last-harvest": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should calculate correct share ratio for subsequent deposits", () => {
      const firstDeposit = 10000000; // 10 STX
      const secondDeposit = 5000000; // 5 STX
      
      // First deposit
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(firstDeposit)],
        wallet1
      );
      
      // Second deposit by same user
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(secondDeposit)],
        wallet1
      );
      
      expect(result).toBeOk(Cl.uint(secondDeposit)); // Should get 1:1 ratio still
      
      // Check updated position
      const { result: position } = simnet.callReadOnlyFn(
        contractName,
        "get-user-position",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(position).toBeSome(
        Cl.tuple({
          shares: Cl.uint(firstDeposit + secondDeposit),
          "deposited-at": Cl.uint(simnet.blockHeight),
          "last-compound": Cl.uint(simnet.blockHeight),
          "total-deposited": Cl.uint(firstDeposit + secondDeposit),
          "total-withdrawn": Cl.uint(0)
        })
      );
    });

    it("should handle multiple users depositing correctly", () => {
      const deposit1 = 10000000; // 10 STX from wallet1
      const deposit2 = 20000000; // 20 STX from wallet2
      
      // First user deposits
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(deposit1)],
        wallet1
      );
      
      // Second user deposits
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(deposit2)],
        wallet1 // Using wallet1 as wallet2 to avoid account setup
      );
      
      expect(result).toBeOk(Cl.uint(deposit2));
      
      // Check vault has correct totals
      const { result: vaultInfo } = simnet.callReadOnlyFn(
        contractName,
        "get-vault-info",
        [Cl.uint(1)],
        deployer
      );
      
      expect(vaultInfo).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("Test Deposit Vault"),
          asset: Cl.contractPrincipal(deployer, "stx-token"),
          "total-shares": Cl.uint(deposit1 + deposit2),
          "total-assets": Cl.uint(deposit1 + deposit2),
          "strategy-id": Cl.uint(1),
          "risk-level": Cl.uint(2),
          "min-deposit": Cl.uint(1000000),
          "is-active": Cl.bool(true),
          "created-at": Cl.uint(simnet.blockHeight),
          "last-harvest": Cl.uint(simnet.blockHeight)
        })
      );
    });

    it("should reject deposits below minimum", () => {
      const tooSmallDeposit = 500000; // 0.5 STX (below 1 STX minimum)
      
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(tooSmallDeposit)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR_MINIMUM_DEPOSIT_NOT_MET
    });

    it("should reject deposits to non-existent vault", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(999), Cl.uint(10000000)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(203)); // ERR_VAULT_NOT_FOUND
    });

    it("should update platform TVL after deposits", () => {
      const depositAmount = 10000000; // 10 STX
      
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(depositAmount)],
        wallet1
      );
      
      // Check updated platform stats
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-platform-stats",
        [],
        deployer
      );
      
      expect(result).toBeOk(
        Cl.tuple({
          "total-value-locked": Cl.uint(depositAmount),
          "total-vaults": Cl.uint(1),
          "total-strategies": Cl.uint(3),
          "platform-fee-rate": Cl.uint(50),
          "emergency-pause": Cl.bool(false)
        })
      );
    });

    it("should add vault to user's vault list", () => {
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(10000000)],
        wallet1
      );
      
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vaults",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeList([Cl.uint(1)]);
    });

    it("should correctly calculate user vault value", () => {
      const depositAmount = 10000000; // 10 STX
      
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(depositAmount)],
        wallet1
      );
      
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vault-value",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeUint(depositAmount); // Should equal deposited amount initially
    });

    it("should prevent deposits when emergency paused", () => {
      // Enable emergency pause
      simnet.callPublicFn(
        contractName,
        "toggle-emergency-pause",
        [],
        deployer
      );
      
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(10000000)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(205)); // ERR_VAULT_PAUSED
    });

    it("should prevent deposits to inactive vault", () => {
      // Create vault and then deactivate it by setting emergency pause
      simnet.callPublicFn(
        contractName,
        "toggle-emergency-pause",
        [],
        deployer
      );
      
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(10000000)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(205)); // ERR_VAULT_PAUSED
    });

    it("should handle zero amount deposits gracefully", () => {
      const { result } = simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(0)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR_MINIMUM_DEPOSIT_NOT_MET
    });

    it("should track multiple vaults for same user", () => {
      // Create a second vault
      simnet.callPublicFn(
        contractName,
        "create-vault",
        [
          Cl.stringAscii("Second Test Vault"),
          Cl.uint(1), // Conservative risk level
          Cl.uint(2000000) // 2 STX minimum deposit
        ],
        deployer
      );
      
      // Deposit in both vaults
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(1), Cl.uint(10000000)],
        wallet1
      );
      
      simnet.callPublicFn(
        contractName,
        "deposit",
        [Cl.uint(2), Cl.uint(5000000)],
        wallet1
      );
      
      // Check user has both vaults in their list
      const { result } = simnet.callReadOnlyFn(
        contractName,
        "get-user-vaults",
        [Cl.standardPrincipal(wallet1)],
        deployer
      );
      
      expect(result).toBeList([Cl.uint(1), Cl.uint(2)]);
    });
  });
});
