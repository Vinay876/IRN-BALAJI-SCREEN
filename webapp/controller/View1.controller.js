sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/BusyIndicator"
], (Controller, MessageBox, MessageToast, Filter, FilterOperator, BusyIndicator) => {
    "use strict";

    return Controller.extend("zirn.controller.View1", {

        onInit: function () {
        },
        onBeforeRebindTable: function (oEvent) {
            // var oBindingParams = oEvent.getParameter("bindingParams");
            // if (this._gdFilters) {
            //     var aFilters = [
            //         new Filter("Plant", FilterOperator.EQ, `'${this._gdFilters.Plant}'`),
            //         // new Filter("Billingdate", FilterOperator.EQ,`datetime'${this._gdFilters.DateFrom}T00:00:00'`),
            //     ];
            //     oBindingParams.filters = oBindingParams.filters.concat(aFilters);
            // }
        },

        openDialog: function () {
            var oTable = this.byId("_IDGenTable");
            var oSelIdx = oTable.getSelectedIndex();

            if (oSelIdx < 0) {
                MessageBox.warning("Please select a row first.");
                return;
            }

            var oCtx = oTable.getContextByIndex(oSelIdx);
            var oData = oCtx.getObject();

            console.log("Selected Row Data:", JSON.stringify(oData));

            this._selectedBillingDoc = oData.Billingdocno || oData.BillingDocNo || oData.billingdocno;
            this._selectedCompanyCode = oData.Bukrs || oData.CompanyCode || oData.bukrs;

            if (!this._transportDialog) {
                this._transportDialog = sap.ui.xmlfragment(
                    "zirn.view.ValueHelpDialog.updateField",
                    this
                );
                this.getView().addDependent(this._transportDialog);
            }

            sap.ui.getCore().byId("tdBillingDocDisplay").setText(
                (this._selectedCompanyCode || "?") + " / " + (this._selectedBillingDoc || "?")
            );

            this._prefillTransportDialog(oData);
            this._transportDialog.open();
        },

        _prefillTransportDialog: function (oData) {
            sap.ui.getCore().byId("tdTransporterName").setValue(oData.Transportername || "");
            sap.ui.getCore().byId("tdTransporterGstin").setValue(oData.Transportergstin || "");
            sap.ui.getCore().byId("tdGrNo").setValue(oData.Grno || "");
            sap.ui.getCore().byId("tdVehicleNum").setValue(oData.Vehiclenum || "");

            if (oData.Grdate) {
                sap.ui.getCore().byId("tdGrDate").setDateValue(new Date(oData.Grdate));
            } else {
                sap.ui.getCore().byId("tdGrDate").setDateValue(new Date());
            }
        },
        _validateTransportForm: function () {
            var sName = sap.ui.getCore().byId("tdTransporterName").getValue().trim();
            var sGstin = sap.ui.getCore().byId("tdTransporterGstin").getValue().trim();

            if (!sName) {
                MessageBox.error("Transporter Name is required.");
                return false;
            }
            if (sGstin && sGstin.length !== 15) {
                MessageBox.error("Transporter GSTIN must be exactly 15 characters.");
                return false;
            }
            return true;
        },

        onGstinLiveChange: function (oEvent) {
            oEvent.getSource().setValue(
                oEvent.getSource().getValue().toUpperCase()
            );
        },

        handleSOValueHelp: function () {
            if (!this._transporterVHDialog) {
                this._transporterVHDialog = sap.ui.xmlfragment(
                    "zirn.view.ValueHelpDialog.transporterVH",
                    this
                );
                this.getView().addDependent(this._transporterVHDialog);
            }

            this._transporterVHDialog.bindAggregation("items", {
                path: "/zcds_VH_Transp",
                template: new sap.m.StandardListItem({
                    title: "{SupplierName}",
                    description: "{Supplier}",
                    info: "{TaxNumber3}",
                    type: "Active"
                })
            });

            this._transporterVHDialog.open();
        },

        onTransporterVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");

            var oFilter = new Filter({
                filters: [
                    new Filter("SupplierName", FilterOperator.Contains, sValue),
                    new Filter("Supplier", FilterOperator.Contains, sValue),
                    new Filter("TaxNumber3", FilterOperator.Contains, sValue)
                ],
                and: false
            });

            oEvent.getSource().getBinding("items").filter([oFilter]);
        },
        onTransporterVHConfirm: function (oEvent) {
            var oSelected = oEvent.getParameter("selectedItem");

            if (oSelected) {
                var sName = oSelected.getTitle();
                var sGstin = oSelected.getInfo();

                sap.ui.getCore().byId("tdTransporterName").setValue(sName);

                if (sGstin && sGstin.trim() !== "") {
                    sap.ui.getCore().byId("tdTransporterGstin").setValue(sGstin.trim());
                } else {
                    sap.ui.getCore().byId("tdTransporterGstin").setValue("");
                    MessageToast.show("GSTIN not maintained. Please enter manually.");
                }
            }
            if (this._transporterVHDialog.getBinding("items")) {
                this._transporterVHDialog.getBinding("items").filter([]);
            }
        },
        onTransporterVHClose: function () {
            if (this._transporterVHDialog.getBinding("items")) {
                this._transporterVHDialog.getBinding("items").filter([]);
            }
        },

        onSaveTransporter: function () {
            if (!this._validateTransportForm()) { return; }

            var sGrDateVal = "";
            var oGrDate = sap.ui.getCore().byId("tdGrDate").getDateValue();
            if (oGrDate) {
                var pad = function (n) { return String(n).padStart(2, "0"); };
                sGrDateVal = oGrDate.getFullYear() + "-"
                    + pad(oGrDate.getMonth() + 1) + "-"
                    + pad(oGrDate.getDate());
            }

            var oPayload = {
                bukrs: this._selectedCompanyCode,
                billingdocno: this._selectedBillingDoc,
                transportername: sap.ui.getCore().byId("tdTransporterName").getValue().trim(),
                transportergstin: sap.ui.getCore().byId("tdTransporterGstin").getValue().trim(),
                grno: sap.ui.getCore().byId("tdGrNo").getValue().trim(),
                grdate: sGrDateVal,
                vehiclenum: sap.ui.getCore().byId("tdVehicleNum").getValue().trim()
            };

            sap.ui.core.BusyIndicator.show(0);

            jQuery.ajax({
                url: "/sap/bc/http/sap/ZHTTP_TRANSPORTERDETAILS?sap-client=080",
                method: "POST",
                contentType: "application/json",
                headers: { "Accept": "application/json" },
                data: JSON.stringify(oPayload),

                success: function (oResponse) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageToast.show(
                        oResponse.message || "Transporter saved successfully."
                    );
                    this._transportDialog.close();
                    this.byId("_IDGenSmartTable").rebindTable();
                }.bind(this),

                error: function (oErr) {
                    sap.ui.core.BusyIndicator.hide();
                    var sMsg = "Save failed.";
                    try {
                        sMsg = JSON.parse(oErr.responseText).message || sMsg;
                    } catch (e) { }
                    MessageBox.error(sMsg);
                }.bind(this)
            });
        },

        onCloseTransportDialog: function () {
            this._transportDialog.close();
        },

        onClickGenerateData: function () {
            if (!this._generateDataDialog) {
                this._generateDataDialog = sap.ui.xmlfragment(
                    "zirn.view.ValueHelpDialog.generateData",
                    this
                );
                this.getView().addDependent(this._generateDataDialog);
            }

            sap.ui.getCore().byId("gdPlant").setValue("");
            sap.ui.getCore().byId("gdDateFrom").setDateValue(null);
            sap.ui.getCore().byId("gdDateTo").setDateValue(null);

            this._generateDataDialog.open();
        },

        onGdDateFromChange: function (oEvent) {
            var oDateFrom = oEvent.getSource().getDateValue();
            var oDateTo = sap.ui.getCore().byId("gdDateTo").getDateValue();
            if (oDateFrom && !oDateTo) {
                sap.ui.getCore().byId("gdDateTo").setDateValue(new Date(oDateFrom));
            }
        },

        onGdDateToChange: function (oEvent) {
            var oDateFrom = sap.ui.getCore().byId("gdDateFrom").getDateValue();
            var oDateTo = oEvent.getSource().getDateValue();
            if (oDateFrom && oDateTo && oDateTo < oDateFrom) {
                MessageBox.error("Billing Date To cannot be before Billing Date From.");
                oEvent.getSource().setDateValue(null);
            }
        },

        onPlantValueHelp: function () {
            MessageToast.show("Plant value help — connect to your F4 helper.");
        },
        onCloseGenerateDataDialog: function () {
            this._generateDataDialog.close();
        },

        _validateGenerateDataForm: function () {
            var sPlant = sap.ui.getCore().byId("gdPlant").getValue().trim();
            var oDateFrom = sap.ui.getCore().byId("gdDateFrom").getDateValue();
            var oDateTo = sap.ui.getCore().byId("gdDateTo").getDateValue();

            if (!sPlant) {
                MessageBox.error("Plant is required."); return false;
            }
            if (!oDateFrom) {
                MessageBox.error("Date From is required."); return false;
            }
            if (!oDateTo) {
                MessageBox.error("Date To is required."); return false;
            }
            if (oDateTo < oDateFrom) {
                MessageBox.error("Date To cannot be before Date From."); return false;
            }
            return true;
        },

        onFetchGenerateData: function () {
            if (!this._validateGenerateDataForm()) { return; }

            var sPlant = sap.ui.getCore().byId("gdPlant").getValue().trim();
            var oDateFrom = sap.ui.getCore().byId("gdDateFrom").getDateValue();
            var oDateTo = sap.ui.getCore().byId("gdDateTo").getDateValue();

            var fnFmt = function (oDate) {
                var pad = function (n) { return String(n).padStart(2, "0"); };
                return oDate.getFullYear() + "-"
                    + pad(oDate.getMonth() + 1) + "-"
                    + pad(oDate.getDate());
            };

            var sDateFrom = fnFmt(oDateFrom);
            var sDateTo = fnFmt(oDateTo);
            let that = this;

            var sUrl = "/sap/bc/http/sap/ZHTTP_GENERATEDATA"
                + "?sap-client=080"
                + "&plant=" + encodeURIComponent(sPlant)
                + "&datefrom=" + encodeURIComponent(sDateFrom)
                + "&dateto=" + encodeURIComponent(sDateTo);

            sap.ui.core.BusyIndicator.show(0);

            jQuery.ajax({
                url: sUrl,
                method: "GET",
                headers: { "Accept": "application/json" },

                success: function (oResponse) {
                    sap.ui.core.BusyIndicator.hide();
                    var sMsg = (oResponse && oResponse.message)
                        ? oResponse.message : "Data generated successfully.";

                    MessageBox.success(sMsg, {
                        title: "Generate Data",
                        onClose: function () {
                            this._generateDataDialog.close();
                            this._gdFilters = {
                                Plant: sPlant,
                                DateFrom: sDateFrom,
                                DateTo: sDateTo
                            };
                            that.byId("_IDGenSmartTable").rebindTable();
                        }.bind(this)
                    });
                }.bind(this),

                error: function (oErr) {
                    sap.ui.core.BusyIndicator.hide();
                    var sErrMsg = "Data generation failed.";
                    try {
                        var oBody = JSON.parse(oErr.responseText);
                        sErrMsg = oBody.message || oBody.error || sErrMsg;
                    } catch (e) {
                        sErrMsg = oErr.responseText || sErrMsg;
                    }
                    MessageBox.error(sErrMsg, { title: "Error" });
                }.bind(this)
            });
        },
        onPlantValueHelp: function () {
            if (!this._plantVHDialog) {
                this._plantVHDialog = sap.ui.xmlfragment(
                    "zirn.view.ValueHelpDialog.plantVH",
                    this
                );
                this.getView().addDependent(this._plantVHDialog);
            }

            this._plantVHDialog.bindAggregation("items", {
                path: "/ZPLANTVHSet",
                template: new sap.m.StandardListItem({
                    title: "{Plant}",
                    description: "{PlantName}",
                    info: "{CompanyCode}",
                    type: "Active"
                })
            });

            this._plantVHDialog.open();
        },

        onPlantVHSearch: function (oEvent) {
            var sValue = oEvent.getParameter("value");

            var oFilter = new Filter({
                filters: [
                    new Filter("Plant", FilterOperator.Contains, sValue),
                    new Filter("PlantName", FilterOperator.Contains, sValue),
                    new Filter("CompanyCode", FilterOperator.Contains, sValue)
                ],
                and: false
            });

            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        onPlantVHConfirm: function (oEvent) {
            var oSelected = oEvent.getParameter("selectedItem");

            if (oSelected) {
                sap.ui.getCore().byId("gdPlant")
                    .setValue(oSelected.getTitle())
                    .setTooltip(oSelected.getDescription());
            }

            this._plantVHDialog.getBinding("items").filter([]);
            this._plantVHDialog.close();
        },

        onPlantVHClose: function () {
            this._plantVHDialog.getBinding("items").filter([]);
            this._plantVHDialog.close();
        },

        onClickIRN: function () {
            var oTable = this.byId("_IDGenTable");
            var oSelIdx = oTable.getSelectedIndex();

            if (oSelIdx < 0) {
                MessageBox.warning("Please select a row first.");
                return;
            }

            var oCtx = oTable.getContextByIndex(oSelIdx);
            var oData = oCtx.getObject();
            let that = this;

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_GENERATEIRN",
                type: "POST",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {
                    that.byId("_IDGenSmartTable").rebindTable();
                    BusyIndicator.hide();
                    MessageBox.show(result);
                },
                error: function (error) {

                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },
        _getSelectedRowData: function () {
            var oTable = this.byId("_IDGenTable");
            var oSelIdx = oTable.getSelectedIndex();

            if (oSelIdx < 0) {
                MessageBox.warning("Please select a row first.");
                return null;
            }

            return oTable.getContextByIndex(oSelIdx).getObject();
        },

        _postToService: function (sUrl, oPayload, sSuccessTitle, fnOnSuccess) {
            sap.ui.core.BusyIndicator.show(0);

            jQuery.ajax({
                url: sUrl,
                method: "POST",
                contentType: "application/json",
                headers: { "Accept": "application/json" },
                data: JSON.stringify(oPayload),

                success: function (oResponse) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageToast.show(
                        oResponse.message || "Operation successful.",
                        { duration: 3000 }
                    );

                    if (fnOnSuccess) { fnOnSuccess(); }
                    this.byId("_IDGenSmartTable").rebindTable();
                }.bind(this),

                error: function (oErr) {
                    sap.ui.core.BusyIndicator.hide();
                    var sMsg = "Operation failed.";
                    try { sMsg = JSON.parse(oErr.responseText).message || sMsg; } catch (e) { }
                    MessageBox.error(sMsg, { title: "Error" });
                }.bind(this)
            });
        },

        _buildPayload: function (oData) {
            return {
                billingdocno: oData.BillingDocNo || oData.Billingdocno,
                fiscalyear: oData.FiscalYear || oData.Fiscalyear,
                soldtoparty: oData.SoldToParty || oData.Soldtoparty
            };
        },


        onClickEwayBill: function () {
            var oData = this._getSelectedRowData();
            if (!oData) { return; }
            let that = this;

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_GENERATEEWAYBILL",
                type: "POST",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {
                    BusyIndicator.hide();
                    MessageBox.information(result);
                    that.byId("_IDGenSmartTable").rebindTable();
                },
                error: function (error) {
                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },

        onClickIRNJSON: function () {
            var oData = this._getSelectedRowData();
            if (!oData) { return; }

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_GENERATEIRN",
                type: "PUT",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {

                    BusyIndicator.hide();
                    MessageBox.show(result);
                },
                error: function (error) {

                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },
        onClickEWBJSON: function () {
            var oData = this._getSelectedRowData();
            if (!oData) { return; }

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_GENERATEEWAYBILL",
                type: "PUT",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {
                    BusyIndicator.hide();
                    MessageBox.information(result);
                },
                error: function (error) {
                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },

        onClickIRNCancleOpen: function () {
            var oData = this._getSelectedRowData();
            if (!oData) { return; }
            let that = this;

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_CANCLEIRN",
                type: "POST",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {
                    BusyIndicator.hide();
                    MessageBox.show(result);
                    that.byId("_IDGenSmartTable").rebindTable();
                },
                error: function (error) {
                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },

        onClickEWBCancleOpen: function () {
            var oData = this._getSelectedRowData();
            if (!oData) { return; }
            let that = this;

            BusyIndicator.show(0);
            $.ajax({
                url: "/sap/bc/http/sap/ZHTTP_CANCLEEWAYBILL",
                type: "POST",
                data: JSON.stringify({
                    BillingDocument: oData.BillingDocNo,
                    CompanyCode: oData.CompanyCode
                }),
                contentType: "application/json",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                success: function (result) {
                    BusyIndicator.hide();
                    MessageBox.show(result);
                    that.byId("_IDGenSmartTable").rebindTable();
                },
                error: function (error) {
                    BusyIndicator.hide();
                    MessageBox.error(error.responseText);
                }
            });
        },

        onSelectionChange: function () {

        },
    });
}); 