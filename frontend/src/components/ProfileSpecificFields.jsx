import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Building2, Store, MapPin, Heart, User, Star, Clock, Camera, Link as LinkIcon, AlertTriangle, Phone, Pill, PawPrint } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

// Clase común para selects con estilo burbuja iOS
const selectClassName = "bubble-native-select w-full";

const ProfileSpecificFields = ({ cardType, customFields, onChange }) => {
  const { t } = useLanguage();

  const updateField = (fieldName, value) => {
    onChange({
      ...customFields,
      [fieldName]: value
    });
  };

  const addArrayItem = (fieldName, defaultItem) => {
    const current = customFields[fieldName] || [];
    updateField(fieldName, [...current, defaultItem]);
  };

  const updateArrayItem = (fieldName, index, key, value) => {
    const current = [...(customFields[fieldName] || [])];
    current[index] = { ...current[index], [key]: value };
    updateField(fieldName, current);
  };

  const removeArrayItem = (fieldName, index) => {
    const current = (customFields[fieldName] || []).filter((_, i) => i !== index);
    updateField(fieldName, current);
  };

  // PERSONAL fields
  if (cardType === "personal") {
    return (
      <Card className="glass-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            <CardTitle>{__t("profileFields.personal.sectionTitle")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.personal.profession")}</label>
              <Input
                placeholder={__t("Diseñador UX, Abogado, etc.")}
                value={customFields.profession || ""}
                onChange={(e) => updateField("profession", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.personal.company")}</label>
              <Input
                placeholder={__t("Empresa actual")}
                value={customFields.company || ""}
                onChange={(e) => updateField("company", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("profileFields.personal.availability")}</label>
            <Input
              placeholder={__t("Disponible para proyectos freelance")}
              value={customFields.availability || ""}
              onChange={(e) => updateField("availability", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("profileFields.personal.portfolio")}</label>
            <Input
              placeholder="https://miportafolio.com"
              value={customFields.portfolio || ""}
              onChange={(e) => updateField("portfolio", e.target.value)}
            />
          </div>
          {/* Interests */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">{__t("profileFields.personal.interests")}</label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addArrayItem("interests", { name: "" })}
              >
                <Plus className="w-4 h-4 mr-1" />
                {__t("profileFields.personal.addInterest")}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(customFields.interests || []).map((interest, index) => (
                <div key={`interest-${index}`} className="flex items-center gap-1 bg-muted rounded-full px-3 py-1">
                  <Input
                    className="h-6 w-24 border-0 bg-transparent p-0 text-sm"
                    placeholder={__t("Interés")}
                    value={interest.name}
                    onChange={(e) => updateArrayItem("interests", index, "name", e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => removeArrayItem("interests", index)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // EMPRESARIAL / Corporate fields
  if (cardType === "empresarial") {
    return (
      <Card className="glass-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary" />
            <CardTitle>{__t("profileFields.empresarial.sectionTitle")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.empresarial.position")} *</label>
              <Input
                placeholder={__t("Director de Marketing")}
                value={customFields.position || ""}
                onChange={(e) => updateField("position", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.empresarial.department")}</label>
              <Input
                placeholder={__t("Marketing, Ventas, IT...")}
                value={customFields.department || ""}
                onChange={(e) => updateField("department", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.empresarial.officeLocation")}</label>
              <Input
                placeholder={__t("Piso 5, Oficina 501")}
                value={customFields.officeLocation || ""}
                onChange={(e) => updateField("officeLocation", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.empresarial.directPhone")}</label>
              <Input
                placeholder="+1 234 567 8900"
                value={customFields.directPhone || ""}
                onChange={(e) => updateField("directPhone", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("profileFields.empresarial.assistant")}</label>
            <Input
              placeholder={__t("Nombre del asistente")}
              value={customFields.assistant || ""}
              onChange={(e) => updateField("assistant", e.target.value)}
            />
          </div>
          {/* Responsibilities */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">{__t("profileFields.empresarial.responsibilities")}</label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addArrayItem("responsibilities", { text: "" })}
              >
                <Plus className="w-4 h-4 mr-1" />
                {__t("profileFields.empresarial.addResponsibility")}
              </Button>
            </div>
            {(customFields.responsibilities || []).map((resp, index) => (
              <div key={`resp-${index}`} className="flex items-center gap-2">
                <Input
                  placeholder={__t("Responsabilidad o función")}
                  value={resp.text}
                  onChange={(e) => updateArrayItem("responsibilities", index, "text", e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeArrayItem("responsibilities", index)}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // NEGOCIO / Business fields
  if (cardType === "negocio") {
    return (
      <>
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.negocio.sectionTitle")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.negocio.businessType")}</label>
                <select
                  className={selectClassName}
                  value={customFields.businessType || ""}
                  onChange={(e) => updateField("businessType", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="restaurant">{__t("Restaurante")}</option>
                  <option value="retail">{__t("Tienda / Retail")}</option>
                  <option value="service">{__t("Servicios")}</option>
                  <option value="healthcare">{__t("Salud")}</option>
                  <option value="education">{__t("Educación")}</option>
                  <option value="technology">{__t("Tecnología")}</option>
                  <option value="other">{__t("Otro")}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.negocio.foundedYear")}</label>
                <Input
                  type="number"
                  placeholder="2020"
                  value={customFields.foundedYear || ""}
                  onChange={(e) => updateField("foundedYear", e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.negocio.schedule")}</label>
                <Input
                  placeholder={__t("Lun-Vie 9am-6pm")}
                  value={customFields.schedule || ""}
                  onChange={(e) => updateField("schedule", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.negocio.priceRange")}</label>
                <select
                  className={selectClassName}
                  value={customFields.priceRange || ""}
                  onChange={(e) => updateField("priceRange", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="$">{__t("$ - Económico")}</option>
                  <option value="$$">$$ - Moderado</option>
                  <option value="$$$">$$$ - Premium</option>
                  <option value="$$$$">$$$$ - Lujo</option>
                </select>
              </div>
            </div>
            {/* Services - Improved */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("profileFields.negocio.services")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("services", { name: "", description: "", price: "", duration: "" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("profileFields.negocio.addService")}
                </Button>
              </div>
              {(customFields.services || []).map((service, index) => (
                <div key={`service-${index}`} className="p-3 border border-border rounded-xl space-y-2 bg-background/50">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder={__t("Nombre del servicio")}
                      value={service.name}
                      onChange={(e) => updateArrayItem("services", index, "name", e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeArrayItem("services", index)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                  <Input
                    placeholder={__t("Descripción breve del servicio")}
                    value={service.description || ""}
                    onChange={(e) => updateArrayItem("services", index, "description", e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder={__t("Precio (ej: $50)")}
                      value={service.price}
                      onChange={(e) => updateArrayItem("services", index, "price", e.target.value)}
                    />
                    <Input
                      placeholder={__t("Duración (ej: 1 hora)")}
                      value={service.duration || ""}
                      onChange={(e) => updateArrayItem("services", index, "duration", e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Catalogs / Products Section - NEW */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-primary" />
              <CardTitle>{__t("Catálogos y Productos")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("Productos o Catálogos")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("catalogs", { name: "", description: "", price: "", imageUrl: "", category: "" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("Agregar Producto")}
                </Button>
              </div>
              {(customFields.catalogs || []).map((item, index) => (
                <div key={`item-${index}`} className="p-4 border border-border rounded-xl space-y-3 bg-background/50">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder={__t("Nombre del producto")}
                      value={item.name}
                      onChange={(e) => updateArrayItem("catalogs", index, "name", e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeArrayItem("catalogs", index)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                  <textarea
                    placeholder={__t("Descripción del producto")}
                    value={item.description || ""}
                    onChange={(e) => updateArrayItem("catalogs", index, "description", e.target.value)}
                    className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder={__t("Precio (ej: $99.99)")}
                      value={item.price || ""}
                      onChange={(e) => updateArrayItem("catalogs", index, "price", e.target.value)}
                    />
                    <Input
                      placeholder={__t("Categoría")}
                      value={item.category || ""}
                      onChange={(e) => updateArrayItem("catalogs", index, "category", e.target.value)}
                    />
                  </div>
                  <Input
                    placeholder={__t("URL de imagen del producto")}
                    value={item.imageUrl || ""}
                    onChange={(e) => updateArrayItem("catalogs", index, "imageUrl", e.target.value)}
                  />
                </div>
              ))}
              {(!customFields.catalogs || customFields.catalogs.length === 0) && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {__t("Agrega productos o servicios de tu catálogo para mostrarlos en tu tarjeta")}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Google Reviews Integration */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.negocio.googleReviews")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.negocio.googleMapsUrl")}</label>
              <Input
                placeholder="https://maps.google.com/?cid=..."
                value={customFields.googleMapsUrl || ""}
                onChange={(e) => updateField("googleMapsUrl", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {__t("Copia el enlace de tu negocio en Google Maps para mostrar reseñas")}
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.negocio.websiteUrl")}</label>
              <Input
                placeholder="https://minegocio.com"
                value={customFields.websiteUrl || ""}
                onChange={(e) => updateField("websiteUrl", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Gallery */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.negocio.gallery")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("Fotos del negocio")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("gallery", { url: "", caption: "" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("profileFields.negocio.addPhoto")}
                </Button>
              </div>
              {(customFields.gallery || []).map((photo, index) => (
                <div key={`photo-${index}`} className="flex items-center gap-2">
                  <Input
                    placeholder={__t("URL de la imagen")}
                    value={photo.url}
                    onChange={(e) => updateArrayItem("gallery", index, "url", e.target.value)}
                    className="flex-1"
                  />
                  <Input
                    placeholder={__t("Descripción")}
                    value={photo.caption}
                    onChange={(e) => updateArrayItem("gallery", index, "caption", e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeArrayItem("gallery", index)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  // LUGARES / Places fields
  if (cardType === "lugares") {
    return (
      <Card className="glass-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            <CardTitle>{__t("profileFields.lugares.sectionTitle")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.lugares.locationType")}</label>
              <select
                className={selectClassName}
                value={customFields.locationType || ""}
                onChange={(e) => updateField("locationType", e.target.value)}
              >
                <option value="">{__t("Seleccionar...")}</option>
                <option value="tourist">{__t("Turístico")}</option>
                <option value="historical">{__t("Histórico")}</option>
                <option value="natural">{__t("Natural")}</option>
                <option value="cultural">{__t("Cultural")}</option>
                <option value="religious">{__t("Religioso")}</option>
                <option value="recreational">{__t("Recreacional")}</option>
                <option value="warning">{__t("Zona de Advertencia")}</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.lugares.admissionFee")}</label>
              <Input
                placeholder={__t("Gratis / $10 USD")}
                value={customFields.admissionFee || ""}
                onChange={(e) => updateField("admissionFee", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("profileFields.lugares.openingHours")}</label>
            <Input
              placeholder={__t("Todos los días 8am-6pm")}
              value={customFields.openingHours || ""}
              onChange={(e) => updateField("openingHours", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{__t("profileFields.lugares.accessibility")}</label>
            <Input
              placeholder={__t("Acceso para sillas de ruedas, estacionamiento...")}
              value={customFields.accessibility || ""}
              onChange={(e) => updateField("accessibility", e.target.value)}
            />
          </div>
          {/* Attractions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">{__t("profileFields.lugares.attractions")}</label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addArrayItem("attractions", { name: "", description: "" })}
              >
                <Plus className="w-4 h-4 mr-1" />
                {__t("profileFields.lugares.addAttraction")}
              </Button>
            </div>
            {(customFields.attractions || []).map((attraction, index) => (
              <div key={`attraction-${index}`} className="flex items-center gap-2">
                <Input
                  placeholder={__t("Nombre de la atracción")}
                  value={attraction.name}
                  onChange={(e) => updateArrayItem("attractions", index, "name", e.target.value)}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeArrayItem("attractions", index)}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
          {/* Warnings */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-500" />
                {__t("profileFields.lugares.warnings")}
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addArrayItem("warnings", { text: "" })}
              >
                <Plus className="w-4 h-4 mr-1" />
                {__t("profileFields.lugares.addWarning")}
              </Button>
            </div>
            {(customFields.warnings || []).map((warning, index) => (
              <div key={`warning-${index}`} className="flex items-center gap-2">
                <Input
                  placeholder={__t("Advertencia de seguridad")}
                  value={warning.text}
                  onChange={(e) => updateArrayItem("warnings", index, "text", e.target.value)}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeArrayItem("warnings", index)}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // GUARDIAN fields
  if (cardType === "guardian") {
    return (
      <>
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.guardian.sectionTitle")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.guardian.personName")} *</label>
                <Input
                  placeholder={__t("Nombre de la persona")}
                  value={customFields.personName || ""}
                  onChange={(e) => updateField("personName", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.guardian.relationship")}</label>
                <select
                  className={selectClassName}
                  value={customFields.relationship || ""}
                  onChange={(e) => updateField("relationship", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="child">{__t("Hijo/a")}</option>
                  <option value="parent">{__t("Padre/Madre")}</option>
                  <option value="grandparent">{__t("Abuelo/a")}</option>
                  <option value="spouse">{__t("Esposo/a")}</option>
                  <option value="sibling">{__t("Hermano/a")}</option>
                  <option value="other">{__t("Otro")}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.guardian.bloodType")}</label>
                <select
                  className={selectClassName}
                  value={customFields.bloodType || ""}
                  onChange={(e) => updateField("bloodType", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="A+">{__t("A+")}</option>
                  <option value="A-">A-</option>
                  <option value="B+">{__t("B+")}</option>
                  <option value="B-">B-</option>
                  <option value="AB+">{__t("AB+")}</option>
                  <option value="AB-">AB-</option>
                  <option value="O+">{__t("O+")}</option>
                  <option value="O-">O-</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.guardian.specialNeeds")}</label>
                <Input
                  placeholder={__t("Necesidades especiales")}
                  value={customFields.specialNeeds || ""}
                  onChange={(e) => updateField("specialNeeds", e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Medical Info */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Pill className="w-5 h-5 text-primary" />
              <CardTitle>{__t("Información Médica")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Allergies */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("profileFields.guardian.allergies")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("allergies", { name: "", severity: "moderate" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("profileFields.guardian.addAllergy")}
                </Button>
              </div>
              {(customFields.allergies || []).map((allergy, index) => (
                <div key={`allergy-${index}`} className="flex items-center gap-2">
                  <Input
                    placeholder={__t("Alergia")}
                    value={allergy.name}
                    onChange={(e) => updateArrayItem("allergies", index, "name", e.target.value)}
                    className="flex-1"
                  />
                  <select
                    className="bubble-native-select flex-shrink-0"
                    value={allergy.severity}
                    onChange={(e) => updateArrayItem("allergies", index, "severity", e.target.value)}
                  >
                    <option value="mild">{__t("Leve")}</option>
                    <option value="moderate">{__t("Moderada")}</option>
                    <option value="severe">{__t("Severa")}</option>
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeArrayItem("allergies", index)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
            {/* Medications */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("profileFields.guardian.medications")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("medications", { name: "", dosage: "", frequency: "" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("profileFields.guardian.addMedication")}
                </Button>
              </div>
              {(customFields.medications || []).map((med, index) => (
                <div key={`med-${index}`} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <Input
                    placeholder={__t("Medicamento")}
                    value={med.name}
                    onChange={(e) => updateArrayItem("medications", index, "name", e.target.value)}
                    className="flex-1 min-w-[120px]"
                  />
                  <Input
                    placeholder={__t("Dosis")}
                    value={med.dosage}
                    onChange={(e) => updateArrayItem("medications", index, "dosage", e.target.value)}
                    className="w-24"
                  />
                  <Input
                    placeholder={__t("Frecuencia")}
                    value={med.frequency}
                    onChange={(e) => updateArrayItem("medications", index, "frequency", e.target.value)}
                    className="w-28"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeArrayItem("medications", index)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.guardian.medicalConditions")}</label>
              <textarea
                placeholder={__t("Condiciones médicas importantes")}
                value={customFields.medicalConditions || ""}
                onChange={(e) => updateField("medicalConditions", e.target.value)}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Emergency Contacts */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Phone className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.guardian.emergencyContacts")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{__t("Contactos en caso de emergencia")}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addArrayItem("emergencyContacts", { name: "", phone: "", relationship: "" })}
              >
                <Plus className="w-4 h-4 mr-1" />
                {__t("profileFields.guardian.addEmergencyContact")}
              </Button>
            </div>
            {(customFields.emergencyContacts || []).map((contact, index) => (
              <div key={`contact-${index}`} className="p-3 border border-border rounded-lg space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    placeholder={__t("Nombre")}
                    value={contact.name}
                    onChange={(e) => updateArrayItem("emergencyContacts", index, "name", e.target.value)}
                  />
                  <Input
                    placeholder={__t("Teléfono")}
                    value={contact.phone}
                    onChange={(e) => updateArrayItem("emergencyContacts", index, "phone", e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Input
                      placeholder={__t("Relación")}
                      value={contact.relationship}
                      onChange={(e) => updateArrayItem("emergencyContacts", index, "relationship", e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeArrayItem("emergencyContacts", index)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </>
    );
  }

  // MASCOTAS / Pets fields
  if (cardType === "mascotas") {
    return (
      <>
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <PawPrint className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.mascotas.sectionTitle")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.petName")} *</label>
                <Input
                  placeholder={__t("Nombre de tu mascota")}
                  value={customFields.petName || ""}
                  onChange={(e) => updateField("petName", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.species")}</label>
                <select
                  className={selectClassName}
                  value={customFields.species || ""}
                  onChange={(e) => updateField("species", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="dog">{__t("Perro")}</option>
                  <option value="cat">{__t("Gato")}</option>
                  <option value="bird">{__t("Ave")}</option>
                  <option value="rabbit">{__t("Conejo")}</option>
                  <option value="hamster">{__t("Hámster")}</option>
                  <option value="fish">{__t("Pez")}</option>
                  <option value="turtle">{__t("Tortuga")}</option>
                  <option value="other">{__t("Otro")}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.breed")}</label>
                <Input
                  placeholder={__t("Raza de tu mascota")}
                  value={customFields.breed || ""}
                  onChange={(e) => updateField("breed", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.age")}</label>
                <Input
                  placeholder={__t("Edad (ej: 3 años)")}
                  value={customFields.age || ""}
                  onChange={(e) => updateField("age", e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.color")}</label>
                <Input
                  placeholder={__t("Color del pelaje")}
                  value={customFields.color || ""}
                  onChange={(e) => updateField("color", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.size")}</label>
                <select
                  className={selectClassName}
                  value={customFields.size || ""}
                  onChange={(e) => updateField("size", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="small">{__t("Pequeño")}</option>
                  <option value="medium">{__t("Mediano")}</option>
                  <option value="large">{__t("Grande")}</option>
                  <option value="xlarge">{__t("Muy grande")}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.identifyingMarks")}</label>
              <textarea
                placeholder={__t("Marcas distintivas, cicatrices, manchas especiales...")}
                value={customFields.identifyingMarks || ""}
                onChange={(e) => updateField("identifyingMarks", e.target.value)}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Medical Info for Pet */}
        <Card className="glass-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Pill className="w-5 h-5 text-primary" />
              <CardTitle>{__t("profileFields.mascotas.medicalInfo")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.vaccinated")}</label>
                <select
                  className={selectClassName}
                  value={customFields.vaccinated || ""}
                  onChange={(e) => updateField("vaccinated", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="yes">{__t("Sí, al día")}</option>
                  <option value="partial">{__t("Parcialmente")}</option>
                  <option value="no">{__t("No vacunado")}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.sterilized")}</label>
                <select
                  className={selectClassName}
                  value={customFields.sterilized || ""}
                  onChange={(e) => updateField("sterilized", e.target.value)}
                >
                  <option value="">{__t("Seleccionar...")}</option>
                  <option value="yes">{__t("Sí")}</option>
                  <option value="no">{__t("No")}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.microchip")}</label>
              <Input
                placeholder={__t("Número de microchip (si tiene)")}
                value={customFields.microchip || ""}
                onChange={(e) => updateField("microchip", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.medicalConditions")}</label>
              <textarea
                placeholder={__t("Condiciones médicas, alergias, medicamentos...")}
                value={customFields.petMedicalConditions || ""}
                onChange={(e) => updateField("petMedicalConditions", e.target.value)}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.vetInfo")}</label>
              <Input
                placeholder={__t("Nombre y teléfono del veterinario")}
                value={customFields.vetInfo || ""}
                onChange={(e) => updateField("vetInfo", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Lost Pet Instructions */}
        <Card className="glass-card border-2 border-yellow-500/30">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              <CardTitle className="text-yellow-600">{__t("profileFields.mascotas.ifLostTitle")}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3 bg-yellow-500/10 rounded-lg text-sm text-yellow-700 dark:text-yellow-300">
              {__t("Esta información se mostrará de forma destacada si alguien encuentra a tu mascota")}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.reward")}</label>
              <Input
                placeholder={__t("¿Ofreces recompensa? (ej: $500)")}
                value={customFields.reward || ""}
                onChange={(e) => updateField("reward", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{__t("profileFields.mascotas.lostInstructions")}</label>
              <textarea
                placeholder={__t("Instrucciones si encuentran a tu mascota (ej: No perseguir, es asustadizo. Llamar inmediatamente al número...)")}
                value={customFields.lostInstructions || ""}
                onChange={(e) => updateField("lostInstructions", e.target.value)}
                className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            {/* Owner Contact */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{__t("profileFields.mascotas.ownerContacts")}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addArrayItem("ownerContacts", { name: "", phone: "", relationship: "owner" })}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  {__t("Agregar Contacto")}
                </Button>
              </div>
              {(customFields.ownerContacts || []).map((contact, index) => (
                <div key={`contact-${index}`} className="p-3 border border-border rounded-lg space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      placeholder={__t("Nombre del dueño")}
                      value={contact.name}
                      onChange={(e) => updateArrayItem("ownerContacts", index, "name", e.target.value)}
                    />
                    <Input
                      placeholder={__t("Teléfono")}
                      value={contact.phone}
                      onChange={(e) => updateArrayItem("ownerContacts", index, "phone", e.target.value)}
                    />
                    <div className="flex gap-2">
                      <select
                        className="bubble-native-select flex-1"
                        value={contact.relationship}
                        onChange={(e) => updateArrayItem("ownerContacts", index, "relationship", e.target.value)}
                      >
                        <option value="owner">{__t("Dueño")}</option>
                        <option value="family">{__t("Familiar")}</option>
                        <option value="neighbor">{__t("Vecino")}</option>
                        <option value="vet">{__t("Veterinario")}</option>
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeArrayItem("ownerContacts", index)}
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  // EVENTO / INVITACIÓN: datos propios del acontecimiento (las entradas, RSVP, agenda y álbum van como subtarjetas)
  if (cardType === "evento" || cardType === "invitacion") {
    const inv = cardType === "invitacion";
    const F = [
      ["eventDate", inv ? __t("Fecha") : __t("Fecha del evento"), "date"], ["eventTime", __t("Hora"), "time"],
      ["venue", __t("Lugar"), "text", __t("Salón, teatro, finca…")], ["venueAddress", __t("Dirección"), "text", __t("Calle, ciudad")],
      ["host", inv ? __t("Anfitrión / anfitriones") : __t("Organiza"), "text", inv ? __t("Ana y Carlos") : __t("Empresa o persona")],
      ["dressCode", __t("Código de vestimenta"), "text", __t("Formal, casual, temático…")],
      ["rsvpDeadline", __t("Confirmar antes de"), "date"], ["capacity", __t("Aforo / cupos"), "number", "100"],
      // Evento: datos para publicitar (cartelera, plantillas de evento, Feed, B-Map y B-Mall)
      ...(inv ? [] : [["endDate", __t("Termina el"), "date"], ["ticketPrice", __t("Precio de entrada"), "text", __t("Gratis, desde $20, $15–$40…")], ["ticketUrl", __t("Enlace de entradas (externo, opcional)"), "url", "https://"]]),
    ];
    const CATS = [["concierto", "Concierto"], ["festival", "Festival"], ["conferencia", "Conferencia"], ["taller", "Taller"], ["deportivo", "Deportivo"], ["feria", "Feria"], ["fiesta", "Fiesta"], ["cultural", "Cultural"], ["gastronomico", "Gastronómico"], ["religioso", "Religioso"], ["infantil", "Infantil"], ["networking", "Networking"], ["otro", "Otro"]];
    return (
      <Card className="glass-card" data-testid={`type-fields-${cardType}`}>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            <CardTitle>{inv ? __t("Detalles de la invitación") : __t("Detalles del evento")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {F.map(([k, label, type, ph]) => (
              <div key={k} className="space-y-2">
                <label className="text-sm font-medium">{label}</label>
                <Input type={type} placeholder={ph} value={customFields[k] || ""} onChange={(e) => updateField(k, e.target.value)} data-testid={`field-${k}`} />
              </div>
            ))}
          </div>
          {!inv && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("Tipo de evento")}</label>
                <div className="flex flex-wrap gap-1.5" data-testid="field-eventCategory">
                  {CATS.map(([id, l]) => <button key={id} type="button" onClick={() => updateField("eventCategory", id)} className={`h-8 px-3 rounded-full text-xs font-semibold ${customFields.eventCategory === id ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{__t(l)}</button>)}
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{__t("Cartel / artistas / ponentes (uno por línea)")}</label>
                <textarea rows={3} className="w-full rounded-md border bg-background p-2 text-sm" placeholder={__t("DJ Nova\nLa Banda del Sur\nCharla: Diseño con IA")} value={Array.isArray(customFields.lineup) ? customFields.lineup.join("\n") : customFields.lineup || ""} onChange={(e) => updateField("lineup", e.target.value.split("\n").map((x) => x.trimStart()).slice(0, 12))} data-testid="field-lineup" />
              </div>
            </>
          )}
          <p className="text-[11px] text-muted-foreground">{__t("Entradas QR, confirmación de asistencia, agenda, menú/mesa y álbum colaborativo se activan en la pestaña Subtarjetas.")}</p>
        </CardContent>
      </Card>
    );
  }

  return null;
};

export default ProfileSpecificFields;
